import React, { useState, useEffect, useId, useRef } from 'react';
import { Search, X } from 'lucide-react';
import { searchItems, SearchItem } from '../data/searchIndex';

interface SearchBarProps {
  onNavigate?: (page: string) => void;
  className?: string;
  placeholder?: string;
}

export function SearchBar({ onNavigate, className = '', placeholder = 'Search' }: SearchBarProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<(SearchItem & { score: number })[]>([]);
  const [showResults, setShowResults] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  useEffect(() => {
    if (query.trim().length > 0) {
      const searchResults = searchItems(query);
      setResults(searchResults);
      setShowResults(true);
      setSelectedIndex(0);
    } else {
      setResults([]);
      setShowResults(false);
    }
  }, [query]);

  // Handle click outside to close results
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowResults(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleResultClick = (item: SearchItem) => {
    onNavigate?.(item.page);
    setQuery('');
    setShowResults(false);
    inputRef.current?.blur();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && showResults) {
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent.stopPropagation();
      setShowResults(false);
      return;
    }

    if (!showResults || results.length === 0) return;

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % results.length);
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + results.length) % results.length);
        break;
      case 'Enter':
        e.preventDefault();
        if (results[selectedIndex]) {
          handleResultClick(results[selectedIndex]);
        }
        break;
    }
  };

  const clearSearch = () => {
    setQuery('');
    setResults([]);
    setShowResults(false);
    inputRef.current?.focus();
  };

  const getCategoryColor = (category: string) => {
    const colors: Record<string, string> = {
      Main: 'bg-[#EEF3FB] text-[#2957A4]',
      Records: 'bg-emerald-50 text-emerald-700',
      Academic: 'bg-purple-50 text-purple-700',
      Accreditation: 'bg-amber-50 text-amber-800',
      Management: 'bg-pink-50 text-pink-700',
      Administration: 'bg-rose-50 text-rose-700',
      Research: 'bg-indigo-50 text-indigo-700',
      Planning: 'bg-teal-50 text-teal-700',
      Rankings: 'bg-[#FFF4D8] text-[#8A5C00]',
      People: 'bg-cyan-50 text-cyan-700',
      Department: 'bg-violet-50 text-violet-700',
    };
    return colors[category] || 'bg-[#F1F5F9] text-[#475569]';
  };

  const hasResults = showResults && results.length > 0;
  const activeOptionId =
    hasResults && results[selectedIndex]
      ? `${listboxId}-opt-${selectedIndex}`
      : undefined;

  return (
    <div ref={searchRef} className={`relative ${className}`}>
      <div className="relative">
        <Search
          className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={hasResults}
          aria-controls={hasResults ? listboxId : undefined}
          aria-activedescendant={activeOptionId}
          aria-label="Search modules and features"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => {
            if (query.trim().length > 0) {
              setShowResults(true);
            }
          }}
          placeholder={placeholder}
          className="w-full pl-9 pr-8 py-2 text-xs bg-[#F8FAFC] hover:bg-white focus:bg-white text-[#201E1E] placeholder-[#64748B] border border-[#E2E8F0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2957A4]/25 focus:border-[#2957A4] transition-colors"
        />
        {query && (
          <button
            type="button"
            onClick={clearSearch}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-[#64748B] hover:text-[#201E1E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Search Results Dropdown */}
      {showResults && results.length > 0 && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute top-full left-0 mt-2 w-[min(300px,calc(100vw-2rem))] xl:w-[max(100%,280px)] xl:max-w-[340px] bg-white rounded-xl shadow-xl border border-[#E2E8F0] max-h-80 overflow-y-auto z-50"
        >
          <div className="p-2">
            <div className="text-xs text-[#475569] px-3 py-1.5 font-medium">
              {results.length} result{results.length !== 1 ? 's' : ''} found
            </div>
            {results.map((item, index) => (
              <button
                key={item.id}
                id={`${listboxId}-opt-${index}`}
                type="button"
                role="option"
                aria-selected={index === selectedIndex}
                onClick={() => handleResultClick(item)}
                className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2957A4] ${
                  index === selectedIndex
                    ? 'bg-[#EEF3FB] border-l-2 border-[#2957A4]'
                    : 'hover:bg-[#F8FAFC]'
                }`}
                onMouseEnter={() => setSelectedIndex(index)}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                      <h4 className="text-xs font-semibold text-[#201E1E] truncate">
                        {item.title}
                      </h4>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap ${getCategoryColor(
                          item.category
                        )}`}
                      >
                        {item.category}
                      </span>
                    </div>
                    {item.description && (
                      <p className="text-xs text-[#475569] line-clamp-1">
                        {item.description}
                      </p>
                    )}
                  </div>
                  <Search className="w-3.5 h-3.5 text-[#94A3B8] shrink-0 mt-0.5" />
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* No Results */}
      {showResults && query.trim().length > 0 && results.length === 0 && (
        <div
          role="status"
          aria-live="polite"
          className="absolute top-full left-0 mt-2 w-[min(280px,calc(100vw-2rem))] xl:w-full bg-white rounded-xl shadow-xl border border-[#E2E8F0] z-50"
        >
          <div className="p-4 text-center">
            <Search className="w-7 h-7 text-[#CBD5E1] mx-auto mb-2" aria-hidden="true" />
            <p className="text-xs font-medium text-[#201E1E]">No results found for "{query}"</p>
            <p className="text-xs text-[#64748B] mt-1">Try different keywords</p>
          </div>
        </div>
      )}
    </div>
  );
}
