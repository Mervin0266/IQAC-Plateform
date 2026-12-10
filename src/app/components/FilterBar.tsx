import React from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Search, Filter } from 'lucide-react';
import { useAcademicHierarchy } from '../hooks/useAcademicHierarchy';

interface FilterBarProps {
  filters: {
    campus: string;
    department: string;
    semester: string;
    courseCode: string;
  };
  setFilters: (filters: any) => void;
}

export function FilterBar({ filters, setFilters }: FilterBarProps) {
  const updateFilter = (key: string, value: string) => {
    setFilters({ ...filters, [key]: value });
  };

  const { campuses, departments } = useAcademicHierarchy();

  return (
    <div className="bg-white rounded-xl shadow-xs border border-[#E2E8F0] p-5">
      <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#E2E8F0]">
        <div className="flex items-center space-x-2">
          <Filter className="w-4 h-4 text-[#2957A4]" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-[#201E1E]">Filters</h3>
        </div>
        <button
          type="button"
          onClick={() => setFilters({ campus: '', department: '', semester: '', courseCode: '' })}
          className="text-xs font-semibold text-[#2957A4] hover:text-[#1E407A] transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#2957A4]/30 rounded px-2 py-1"
        >
          Clear All
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Campus Filter */}
        <div>
          <label htmlFor="course-filter-campus" className="block text-xs font-semibold text-[#201E1E] mb-1.5">
            Campus
          </label>
          <Select value={filters.campus} onValueChange={(value) => updateFilter('campus', value)}>
            <SelectTrigger id="course-filter-campus" aria-label="Campus" className="h-9 text-xs bg-white border-[#E2E8F0] text-[#201E1E]">
              <SelectValue placeholder="Select Campus" />
            </SelectTrigger>
            <SelectContent>
              {campuses.length > 0 ? (
                campuses.map(c => (
                  <SelectItem key={c.id} value={c.code}>{c.name}</SelectItem>
                ))
              ) : (
                <>
                  <SelectItem value="bangalore-central">Bangalore Central</SelectItem>
                  <SelectItem value="bangalore-yeshwanthpur">Bangalore Yeshwanthpur</SelectItem>
                  <SelectItem value="delhi-ncr">Delhi NCR</SelectItem>
                  <SelectItem value="pune-lavasa">Pune Lavasa</SelectItem>
                </>
              )}
            </SelectContent>
          </Select>
        </div>

        {/* Department Filter */}
        <div>
          <label htmlFor="course-filter-dept" className="block text-xs font-semibold text-[#201E1E] mb-1.5">
            Department
          </label>
          <Select value={filters.department} onValueChange={(value) => updateFilter('department', value)}>
            <SelectTrigger id="course-filter-dept" aria-label="Department" className="h-9 text-xs bg-white border-[#E2E8F0] text-[#201E1E]">
              <SelectValue placeholder="Select Department" />
            </SelectTrigger>
            <SelectContent>
              {departments.length > 0 ? (
                departments.map(d => (
                  <SelectItem key={d.id} value={d.name}>{d.name}</SelectItem>
                ))
              ) : (
                <>
                  <SelectItem value="computer-science">Computer Science</SelectItem>
                  <SelectItem value="electronics">Electronics &amp; Communication</SelectItem>
                  <SelectItem value="mechanical">Mechanical Engineering</SelectItem>
                  <SelectItem value="business">Business Administration</SelectItem>
                  <SelectItem value="psychology">Psychology</SelectItem>
                  <SelectItem value="literature">English Literature</SelectItem>
                </>
              )}
            </SelectContent>
          </Select>
        </div>

        {/* Semester Filter */}
        <div>
          <label htmlFor="course-filter-sem" className="block text-xs font-semibold text-[#201E1E] mb-1.5">
            Semester
          </label>
          <Select value={filters.semester} onValueChange={(value) => updateFilter('semester', value)}>
            <SelectTrigger id="course-filter-sem" aria-label="Semester" className="h-9 text-xs bg-white border-[#E2E8F0] text-[#201E1E]">
              <SelectValue placeholder="Select Semester" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1">Semester 1</SelectItem>
              <SelectItem value="2">Semester 2</SelectItem>
              <SelectItem value="3">Semester 3</SelectItem>
              <SelectItem value="4">Semester 4</SelectItem>
              <SelectItem value="5">Semester 5</SelectItem>
              <SelectItem value="6">Semester 6</SelectItem>
              <SelectItem value="7">Semester 7</SelectItem>
              <SelectItem value="8">Semester 8</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Course Code Search */}
        <div>
          <label htmlFor="course-filter-code" className="block text-xs font-semibold text-[#201E1E] mb-1.5">
            Course Code
          </label>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#475569]" aria-hidden="true" />
            <input
              id="course-filter-code"
              type="text"
              placeholder="e.g., CSE101"
              value={filters.courseCode}
              onChange={(e) => updateFilter('courseCode', e.target.value)}
              className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-[#E2E8F0] rounded-lg text-[#201E1E] placeholder-[#475569]/70 focus:outline-hidden focus:ring-2 focus:ring-[#2957A4]/30 focus:border-[#2957A4]"
            />
          </div>
        </div>
      </div>
    </div>
  );
}