import Button from '@mui/material/Button';
import { IoIosSearch } from "react-icons/io";
import { fetchDataFromApi } from '../../../utils/api';
import { useContext, useState } from 'react';
import { MyContext } from '../../../App';

import { useNavigate } from 'react-router-dom';
import CircularProgress from '@mui/material/CircularProgress';

const SearchBox = (props) => {

    const [searchFields, setSearchFields] = useState("");
    const [isLoading, setIsLoading] = useState(false);

    const context = useContext(MyContext);

    const history = useNavigate();

    // AI search: understands meaning ("warm jacket for winter") and phrases
    // like "under 2000" or "best rated". See server/routes/search.js.
    const searchProducts = (e) => {
        e?.preventDefault();
        const q = searchFields.trim();
        if (!q || isLoading) return;
        setIsLoading(true);
        fetchDataFromApi(`/api/search/ai?q=${encodeURIComponent(q)}`).then((res) => {
            setIsLoading(false);
            context.setSearchData(
                res && Array.isArray(res.products)
                    ? res
                    : { query: q, products: [], summary: "Search is unavailable right now. Please try again.", error: true }
            );
            props.closeSearch && props.closeSearch();
            history("/search");
        })
    }

    return (
        <form className='headerSearch ml-3 mr-3' onSubmit={searchProducts}>
            <input
                type='text'
                placeholder='Search products, or describe what you need…'
                value={searchFields}
                onChange={(e) => setSearchFields(e.target.value)}
                maxLength={300}
            />
            <Button type="submit" aria-label="Search">
                {
                    isLoading === true ? <CircularProgress /> : <IoIosSearch />
                }
            </Button>
        </form>
    )
}

export default SearchBox;
