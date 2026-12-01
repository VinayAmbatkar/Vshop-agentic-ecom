import Button from '@mui/material/Button';
import { IoIosSearch } from "react-icons/io";
import { useEffect } from 'react';
import SearchPalette from './SearchPalette';

// The header search field is a trigger: clicking it (or Ctrl/⌘+K anywhere)
// opens the search palette, which does live AI search as you type.
// See server/routes/search.js for the search itself.
const SearchBox = ({ open, onOpen, closeSearch }) => {
    useEffect(() => {
        const onKey = (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
                e.preventDefault();
                onOpen && onOpen();
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onOpen]);

    const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || "");

    return (
        <>
            <div
                className='headerSearch sp-trigger ml-3 mr-3'
                role="button"
                tabIndex={0}
                onClick={onOpen}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onOpen && onOpen())}
                aria-label="Open search"
            >
                <span className="sp-trigger-text">Search products, or describe what you need…</span>
                <kbd className="sp-trigger-kbd">{isMac ? "⌘" : "Ctrl"} K</kbd>
                <Button type="button" aria-label="Search" tabIndex={-1}>
                    <IoIosSearch />
                </Button>
            </div>
            <SearchPalette open={Boolean(open)} onClose={closeSearch} />
        </>
    )
}

export default SearchBox;
