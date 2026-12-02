'use strict';

/**
 * Centralized Journal Identification & Eligibility Service
 * Identifies unique journals across all publication records using hierarchy:
 * 1. Verified Scopus Source ID (when previously resolved)
 * 2. Normalized Print ISSN
 * 3. Normalized Electronic ISSN (eISSN)
 * 4. Normalized Exact Journal Title (with ambiguity protection)
 */

const NON_JOURNAL_KEYWORDS = [
  'conference',
  'proceeding',
  'book chapter',
  'chapter',
  'monograph',
  'patent',
  'thesis',
  'dissertation',
  'edited volume'
];

/**
 * Extracts one or more normalized XXXX-XXXX ISSNs from raw publication text.
 */
function parseIssnVariants(rawIssn) {
  if (!rawIssn) {
    return { primaryIssn: null, secondaryIssn: null, allNormalizedIssns: [] };
  }
  const str = String(rawIssn).toUpperCase();
  const tokenMatches = str.match(/\b\d{4}[-\s]?\d{3}[\dX]\b/g) || [];
  const normalizedSet = new Set();

  for (const tok of tokenMatches) {
    const compact = tok.replace(/[^0-9X]/g, '');
    if (compact.length === 8) {
      normalizedSet.add(`${compact.slice(0, 4)}-${compact.slice(4)}`);
    }
  }

  // Fallback: single raw 8-char alphanumeric sequence
  if (normalizedSet.size === 0) {
    const fallbackCompact = str.replace(/[^0-9X]/g, '');
    if (fallbackCompact.length === 8) {
      normalizedSet.add(`${fallbackCompact.slice(0, 4)}-${fallbackCompact.slice(4)}`);
    }
  }

  const allNormalizedIssns = Array.from(normalizedSet);
  return {
    primaryIssn: allNormalizedIssns[0] || null,
    secondaryIssn: allNormalizedIssns[1] || null,
    allNormalizedIssns
  };
}

function normalizeJournalTitle(title) {
  if (!title) return '';
  return String(title)
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[’']/g, "'")
    .toLowerCase();
}

/**
 * Determines whether a publication record is eligible for Scopus journal metrics/quartile enrichment.
 * Strictly preserves conference proceedings, books, book chapters, and WoS-only exclusions.
 */
function evaluatePublicationEligibility(pub) {
  const jType = String(pub.journalType || '').trim().toLowerCase();
  const docType = String(
    pub.customFields?.documentType ||
    pub.customFields?.publicationType ||
    pub.customFields?.sourceType ||
    ''
  ).trim().toLowerCase();

  // Check explicit non-journal document types
  for (const kw of NON_JOURNAL_KEYWORDS) {
    if (docType.includes(kw) || (kw !== 'book' ? jType.includes(kw) : /\bbooks?\b/.test(jType))) {
      return {
        eligible: false,
        reason: `Non-journal document type (${docType || pub.journalType})`
      };
    }
  }

  // Strictly preserve WoS-only distinction: never classify WoS-only journals via Scopus quartiles
  if (jType.includes('wos') && !jType.includes('scopus')) {
    return {
      eligible: false,
      reason: 'WoS-only classification preserved (not eligible for Scopus CiteScore override)'
    };
  }

  const { allNormalizedIssns } = parseIssnVariants(pub.issn);
  const cleanTitle = String(pub.journalName || '').trim();
  const hasUsableTitle = Boolean(cleanTitle && cleanTitle.toLowerCase() !== 'unknown journal' && cleanTitle !== '—');

  if (!pub.scopusSourceId && allNormalizedIssns.length === 0 && !hasUsableTitle) {
    return {
      eligible: false,
      reason: 'Missing ISSN, Scopus Source ID, and valid journal title'
    };
  }

  return {
    eligible: true,
    reason: null
  };
}

/**
 * Groups eligible publications across all academic years into deduplicated unique journal units
 * so external API requests are executed once per unique journal instead of per publication.
 */
function groupEligiblePublicationsByUniqueJournal(publications = []) {
  const groups = new Map();
  const issnToGroupKey = new Map();
  const titleToGroupKey = new Map();
  const sourceIdToGroupKey = new Map();

  let eligibleCount = 0;
  let nonEligibleCount = 0;
  const nonEligibleRecords = [];

  for (const pub of publications) {
    const eligibility = evaluatePublicationEligibility(pub);
    if (!eligibility.eligible) {
      nonEligibleCount++;
      nonEligibleRecords.push({ id: pub.id, reason: eligibility.reason });
      continue;
    }

    eligibleCount++;
    const { primaryIssn, secondaryIssn, allNormalizedIssns } = parseIssnVariants(pub.issn);
    const cleanTitle = String(pub.journalName || '').trim();
    const normTitle = normalizeJournalTitle(cleanTitle);
    const cleanSourceId = pub.scopusSourceId ? String(pub.scopusSourceId).trim() : null;

    // Resolve existing group key via hierarchy: sourceId -> ISSN -> eISSN -> normalizedTitle
    let groupKey = null;
    let matchedByHint = 'title';

    if (cleanSourceId && sourceIdToGroupKey.has(cleanSourceId)) {
      groupKey = sourceIdToGroupKey.get(cleanSourceId);
      matchedByHint = 'scopus_source_id';
    } else {
      for (const issnVal of allNormalizedIssns) {
        if (issnToGroupKey.has(issnVal)) {
          groupKey = issnToGroupKey.get(issnVal);
          matchedByHint = issnVal === secondaryIssn ? 'eissn' : 'issn';
          break;
        }
      }
      if (!groupKey && normTitle && titleToGroupKey.has(normTitle)) {
        // Merge title match into existing group if neither conflicts on different ISSNs
        const candidateKey = titleToGroupKey.get(normTitle);
        const existingGroup = groups.get(candidateKey);
        const conflictingIssn = existingGroup &&
          existingGroup.allIssns.size > 0 &&
          allNormalizedIssns.length > 0 &&
          !allNormalizedIssns.some(i => existingGroup.allIssns.has(i));
        if (!conflictingIssn) {
          groupKey = candidateKey;
        }
      }
    }

    if (!groupKey) {
      if (cleanSourceId) {
        groupKey = `src:${cleanSourceId}`;
        matchedByHint = 'scopus_source_id';
      } else if (primaryIssn) {
        groupKey = `issn:${primaryIssn}`;
        matchedByHint = 'issn';
      } else {
        groupKey = `title:${normTitle}`;
        matchedByHint = 'title';
      }

      groups.set(groupKey, {
        groupKey,
        journalTitle: cleanTitle || `Journal (${primaryIssn || cleanSourceId})`,
        normalizedTitle: normTitle,
        printIssn: primaryIssn,
        eIssn: secondaryIssn,
        allIssns: new Set(allNormalizedIssns),
        scopusSourceId: cleanSourceId,
        matchedBy: matchedByHint,
        publications: []
      });
    }

    const group = groups.get(groupKey);
    // Enrich group identifiers if another publication in the same group supplies missing ISSN/sourceId
    if (!group.scopusSourceId && cleanSourceId) {
      group.scopusSourceId = cleanSourceId;
    }
    if (!group.printIssn && primaryIssn) {
      group.printIssn = primaryIssn;
      if (group.matchedBy === 'title') group.matchedBy = 'issn';
    }
    if (!group.eIssn && secondaryIssn) {
      group.eIssn = secondaryIssn;
    }
    for (const issnVal of allNormalizedIssns) {
      group.allIssns.add(issnVal);
      issnToGroupKey.set(issnVal, groupKey);
    }
    if (cleanSourceId) {
      sourceIdToGroupKey.set(cleanSourceId, groupKey);
    }
    if (normTitle && !titleToGroupKey.has(normTitle)) {
      titleToGroupKey.set(normTitle, groupKey);
    }

    group.publications.push(pub);
  }

  return {
    uniqueJournals: Array.from(groups.values()).map(g => ({
      ...g,
      allIssns: Array.from(g.allIssns)
    })),
    eligibleCount,
    nonEligibleCount,
    nonEligibleRecords
  };
}

/**
 * Extracts integer calendar year from Publication attributes using approved order:
 * publicationYear -> publicationDate -> starting calendar year of academicYear.
 */
function extractPublicationYear(pub) {
  if (pub.publicationYear) {
    const match = String(pub.publicationYear).match(/\b(19\d\d|20\d\d)\b/);
    if (match) return parseInt(match[1], 10);
  }
  if (pub.publicationDate) {
    const match = String(pub.publicationDate).match(/\b(19\d\d|20\d\d)\b/);
    if (match) return parseInt(match[1], 10);
  }
  if (pub.academicYear) {
    const match = String(pub.academicYear).match(/\b(19\d\d|20\d\d)\b/);
    if (match) return parseInt(match[1], 10);
  }
  return null;
}

module.exports = {
  parseIssnVariants,
  normalizeJournalTitle,
  evaluatePublicationEligibility,
  groupEligiblePublicationsByUniqueJournal,
  extractPublicationYear
};
