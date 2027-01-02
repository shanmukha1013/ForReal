import React, { forwardRef } from 'react';
import { Search, X } from 'lucide-react';

// The one search field of the app: beside every page, on Explore and above
// the chats. `onChange` gets the text, `onClear` runs when it is emptied.
export const SearchField = forwardRef(({ value, onChange, onClear, label, placeholder = label, className = '', ...props }, ref) => {
  const clear = () => (onClear ? onClear() : onChange(''));
  return (
    <div className={`search-field ${className}`}>
      <Search size={18} aria-hidden="true" />
      <input
        ref={ref}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          // Escape empties the field first, and leaves it the second time.
          if (e.key !== 'Escape') return;
          e.preventDefault();
          if (value) clear();
          else e.currentTarget.blur();
        }}
        aria-label={label}
        placeholder={placeholder}
        autoComplete="off"
        enterKeyHint="search"
        {...props}
      />
      {value && (
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.parentElement.querySelector('input').focus();
            clear();
          }}
          className="icon-button !h-8 !w-8"
          aria-label="Clear search"
        >
          <X size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  );
});

SearchField.displayName = 'SearchField';
