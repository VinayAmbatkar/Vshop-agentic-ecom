import Sidebar from "../../components/Sidebar";
import Button from "@mui/material/Button";
import { IoIosMenu } from "react-icons/io";
import { CgMenuGridR } from "react-icons/cg";
import { HiViewGrid } from "react-icons/hi";
import { TfiLayoutGrid4Alt } from "react-icons/tfi";
import { FaAngleDown } from "react-icons/fa6";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { useContext, useEffect, useState } from "react";
import ProductItem from "../../components/ProductItem";


import { useNavigate, useParams } from "react-router-dom";
import { fetchDataFromApi } from "../../services/api";
import { NoProducts, ProductSkeletonRow } from "../../components/ProductStates";
import { FaFilter } from "react-icons/fa";

import { MyContext } from "../../context/MyContext";

const readLocation = () => {
  const loc = localStorage.getItem("location");
  return loc && loc !== "null" && loc !== "undefined" ? loc : "All";
};

const Listing = () => {
  const [anchorEl, setAnchorEl] = useState(null);
  const [productView, setProductView] = useState("four");
  const [productData, setProductData] = useState([]);
  const currentLocation = readLocation();
  const [isLoading, setisLoading] = useState(true);
  const [filterId, setFilterId] = useState("");

  
  const history = useNavigate();

  const openDropdown = Boolean(anchorEl);

  const context = useContext(MyContext);

  const { id } = useParams();

  useEffect(() => {
    window.scrollTo(0, 0);
    setFilterId("");

    let url = window.location.href;
    let apiEndPoint = "";

    if (url.includes("subCat")) {
      apiEndPoint = `/api/products/subCatId?subCatId=${id}&location=${localStorage.getItem(
        "location"
      )}`;
    }
    if (url.includes("category")) {
      apiEndPoint = `/api/products/catId?catId=${id}&location=${localStorage.getItem(
        "location"
      )}`;
    }

    setisLoading(true);
    fetchDataFromApi(`${apiEndPoint}`).then((res) => {
      if (res && Array.isArray(res.products)) {
        setProductData(res);
      }
      setisLoading(false);
    });

    context.setEnableFilterTab(true);

  }, [id]);


  const handleChangePage = (event, value) => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
    let url = window.location.href;
    let apiEndPoint = "";

    if (url.includes("subCat")) {
      apiEndPoint = `/api/products/subCatId?subCatId=${id}&location=${localStorage.getItem(
        "location"
      )}&page=${value}&perPage=8`;
    }
    if (url.includes("category")) {
      apiEndPoint = `/api/products/catId?catId=${id}&location=${localStorage.getItem(
        "location"
      )}&page=${value}&perPage=8`;
    }

    setisLoading(true);
    fetchDataFromApi(`${apiEndPoint}`).then((res) => {
      if (res && Array.isArray(res.products)) {
        setProductData(res);
      }
      setisLoading(false);
    });



  };

  const filterData = (subCatId) => {
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
    //setFilterId(subCatId);
    //setisLoading(true);

    // fetchDataFromApi(
    //   `/api/products/subCatId?subCatId=${subCatId}&location=${localStorage.getItem(
    //     "location"
    //   )}`
    // ).then((res) => {
    //   setProductData(res);
    //   setisLoading(false);
    // });


      history(`/products/subCat/${subCatId}`)

  };

  const filterByPrice = (price, subCatId) => {
    var window_url = window.location.href;
    var api_EndPoint = "";


    if (window_url.includes("subCat")) {
      api_EndPoint = `/api/products/fiterByPrice?minPrice=${
        price[0]
      }&maxPrice=${price[1]}&subCatId=${id}&location=${localStorage.getItem(
        "location"
      )}`;
    }
    if (window_url.includes("category")) {
      api_EndPoint = `/api/products/fiterByPrice?minPrice=${
        price[0]
      }&maxPrice=${price[1]}&catId=${id}&location=${localStorage.getItem(
        "location"
      )}`;
    }

    setisLoading(true);

    fetchDataFromApi(api_EndPoint).then((res) => {
      if (res && Array.isArray(res.products)) {
        setProductData(res);
      }
      setisLoading(false);
    });
  };

  const filterByRating = (rating, subCatId) => {
    setisLoading(true);
    let url = window.location.href;
    let apiEndPoint = "";

    if (url.includes("subCat")) {
      apiEndPoint = `/api/products/rating?rating=${rating}&subCatId=${id}&location=${localStorage.getItem(
        "location"
      )}`;
    }
    if (url.includes("category")) {
      apiEndPoint = `/api/products/rating?rating=${rating}&catId=${id}&location=${localStorage.getItem(
        "location"
      )}`;
    }

    fetchDataFromApi(apiEndPoint).then((res) => {
      if (res && Array.isArray(res.products)) {
        setProductData(res);
      }
      setisLoading(false);
      window.scrollTo({
        top: 0,
        behavior: "smooth",
      });
    });
  };

  const handleChange = (event, value) => {
    setisLoading(true);
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
    fetchDataFromApi(
      `/api/products?subCatId=${id}&page=${value}&perPage=6&location=${localStorage.getItem(
        "location"
      )}`
    ).then((res) => {
      if (res && Array.isArray(res.products)) {
        setProductData(res);
      }
      setisLoading(false);
    });
  };


  return (
    <>
      <section className="product_Listing_Page pt-5">
        <div className="container">
          <div className="productListing d-flex">
            <Sidebar
              filterData={filterData}
              filterByPrice={filterByPrice}
              filterByRating={filterByRating}
              isOpenFilter={context?.isOpenFilters}
            />

            <div className="content_right">
              <div className="showBy mt-0 mb-3 d-flex align-items-center">
                <div className="d-flex align-items-center btnWrapper">
                  <Button
                    className={productView === "one" && "act"}
                    onClick={() => setProductView("one")}
                  >
                    <IoIosMenu />
                  </Button>

                  <Button
                    className={productView === "three" && "act"}
                    onClick={() => setProductView("three")}
                  >
                    <CgMenuGridR />
                  </Button>
                  <Button
                    className={productView === "four" && "act"}
                    onClick={() => setProductView("four")}
                  >
                    <TfiLayoutGrid4Alt />
                  </Button>
                </div>
              </div>

              <div className="productListing">
                {isLoading === true ? (
                  <div className="w-100">
                    <ProductSkeletonRow count={productView === "four" ? 4 : 3} />
                  </div>
                ) : !productData?.products?.length ? (
                  <div className="w-100">
                    <NoProducts
                      title={
                        currentLocation !== "All"
                          ? `No products found in ${currentLocation}`
                          : "No products found"
                      }
                      text={
                        currentLocation !== "All"
                          ? `Nothing here ships to ${currentLocation} yet. Try another location, or see everything we sell.`
                          : "Nothing matches these filters. Try a different price range or rating."
                      }
                      actionLabel={currentLocation !== "All" ? "Show all locations" : undefined}
                      onAction={() => {
                        localStorage.setItem("location", "All");
                        window.location.reload();
                      }}
                    />
                  </div>
                ) : (
                  <>
                    {productData?.products?.slice(0)
                      .reverse().map((item, index) => {
                      return (
                        <ProductItem
                          key={index}
                          itemView={productView}
                          item={item}
                        />
                      );
                    })}
                  </>
                )}
              </div>
              
              
            </div>
          </div>
        </div>
      </section>

     
    </>
  );
};

export default Listing;
