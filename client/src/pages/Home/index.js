import HomeBanner from "../../components/HomeBanner";
import Button from "@mui/material/Button";
import { IoIosArrowRoundForward } from "react-icons/io";
import React, { useContext, useEffect, useMemo, useState } from "react";
import { Swiper, SwiperSlide } from "swiper/react";
import "swiper/css";
import "swiper/css/navigation";
import { Navigation } from "swiper/modules";
import ProductItem from "../../components/ProductItem";
import HomeCat from "../../components/HomeCat";

import { MyContext } from "../../context/MyContext";
import { fetchDataFromApi } from "../../services/api";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import homeBannerPlaceholder from "../../assets/images/homeBannerPlaceholder.jpg";
import Banners from "../../components/Banners";
import { Link } from "react-router-dom";
import { optimizeImg } from "../../utils/image";
import { NoProducts, ProductSkeletonRow } from "../../components/ProductStates";

const CACHE_PREFIX = "vshop_home_v1_";
const CACHE_MAX_AGE = 30 * 60 * 1000;
const tabCache = new Map(); // "location|category" -> products, for this session

// The shopper's chosen location; "All" until they pick one.
const getLocation = () => {
  try {
    const loc = localStorage.getItem("location");
    if (loc && loc !== "null" && loc !== "undefined") return loc;
    localStorage.setItem("location", "All");
  } catch {
    /* storage blocked */
  }
  return "All";
};

const readHomeCache = (loc) => {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_PREFIX + loc) || "null");
    return c && Date.now() - c.ts < CACHE_MAX_AGE ? c : null;
  } catch {
    return null;
  }
};

const writeHomeCache = (loc, patch) => {
  try {
    const prev = readHomeCache(loc) || {};
    localStorage.setItem(CACHE_PREFIX + loc, JSON.stringify({ ...prev, ...patch, ts: Date.now() }));
  } catch {
    /* quota or blocked storage: caching is optional */
  }
};

const showAllLocations = () => {
  try {
    localStorage.setItem("location", "All");
  } catch {
    /* ignore */
  }
  window.location.href = "/";
};

const Home = () => {
  // Product lists: null = still loading (skeleton), [] = nothing in this
  // location (empty state), otherwise the products. Seeded from the last
  // visit's cache so returning shoppers see products instantly.
  const location = useMemo(getLocation, []);
  const cached = useMemo(() => readHomeCache(location), [location]);
  const [featuredProducts, setFeaturedProducts] = useState(cached?.featured ?? null);
  const [productsData, setProductsData] = useState(cached?.products ? { products: cached.products } : null);
  const [selectedCat, setselectedCat] = useState();
  const [filterData, setFilterData] = useState(null);
  const [homeSlides, setHomeSlides] = useState([]);

  const [value, setValue] = React.useState(0);

  const [isLoading, setIsLoading] = useState(false);
  const [bannerList, setBannerList] = useState([]);
  const [randomCatProducts, setRandomCatProducts] = useState(null);
  const [homeSideBanners, setHomeSideBanners] = useState([]);
  const [homeBottomBanners, setHomeBottomBanners] = useState([]);

  const context = useContext(MyContext);

  const handleChange = (event, newValue) => {
    setValue(newValue);
  };

  const selectCat = (cat) => {
    setselectedCat(cat);
  };

  useEffect(() => {
    window.scrollTo(0, 0);
    context.setisHeaderFooterShow(true);
    setselectedCat(context.categoryData[0]?.name);

    // Always fetch: a first-time visitor has no saved location yet (App sets it
    // later), which used to leave these rows spinning forever.
    const loc = encodeURIComponent(location);
    fetchDataFromApi(`/api/products/featured?location=${loc}`).then((res) => {
      const list = Array.isArray(res) ? res : [];
      setFeaturedProducts(list);
      writeHomeCache(location, { featured: list });
    });

    fetchDataFromApi(`/api/products?page=1&perPage=8&location=${loc}`).then((res) => {
      const list = res && Array.isArray(res.products) ? res.products : [];
      setProductsData({ ...(res || {}), products: list });
      writeHomeCache(location, { products: list });
    });

    fetchDataFromApi("/api/homeBanner").then((res) => {
      if (Array.isArray(res)) {
        setHomeSlides(res);
      }
    });

    fetchDataFromApi("/api/banners").then((res) => {
      if (Array.isArray(res)) {
        setBannerList(res);
      }
    });

    fetchDataFromApi("/api/homeSideBanners").then((res) => {
      if (Array.isArray(res)) {
        setHomeSideBanners(res);
      } else {
        console.error("Failed to load home side banners:", res);
        context.setAlertBox({
          open: true,
          error: true,
          msg: res?.message || "Failed to load home side banners.",
        });
      }
    });

    fetchDataFromApi("/api/homeBottomBanners").then((res) => {
      if (Array.isArray(res)) {
        setHomeBottomBanners(res);
      }
    });

    context.setEnableFilterTab(false);
    context.setIsBottomShow(true);
  }, []);

  useEffect(() => {
    if (context.categoryData[0] !== undefined) {
      setselectedCat(context.categoryData[0].name);
    }

    if (context.categoryData?.length !== 0) {
      const randomIndex = Math.floor(
        Math.random() * context.categoryData.length
      );

     
      const cat = context.categoryData[randomIndex];
      setRandomCatProducts({ catName: cat?.name, catId: cat?.id, products: null });
      fetchDataFromApi(
        `/api/products/catId?catId=${cat?.id}&location=${encodeURIComponent(location)}`
      ).then((res) => {
        setRandomCatProducts({
          catName: cat?.name,
          catId: cat?.id,
          products: res && Array.isArray(res.products) ? res.products : [],
        });
      });
    }
  }, [context.categoryData]);

  useEffect(() => {
    if (selectedCat === undefined) return;
    // Tabs already visited this session switch instantly.
    const key = `${location}|${selectedCat}`;
    if (tabCache.has(key)) {
      setFilterData(tabCache.get(key));
      setIsLoading(false);
      return;
    }
    let live = true;
    setIsLoading(true);
    fetchDataFromApi(
      `/api/products/catName?catName=${encodeURIComponent(selectedCat)}&location=${encodeURIComponent(location)}`
    ).then((res) => {
      const list = res && Array.isArray(res.products) ? res.products : [];
      tabCache.set(key, list);
      if (!live) return; // a newer tab was picked meanwhile
      setFilterData(list);
      setIsLoading(false);
    });
    return () => {
      live = false;
    };
  }, [selectedCat]);

  const emptyRow = (what) => (
    <NoProducts
      compact
      title={location !== "All" ? `No products found in ${location}` : "No products found"}
      text={
        location !== "All"
          ? `We don't have ${what} for ${location} yet. Try another location, or see everything we sell.`
          : `There are no ${what} right now. Check back soon.`
      }
      actionLabel={location !== "All" ? "Show all locations" : undefined}
      onAction={showAllLocations}
    />
  );

  return (
    <>
      {homeSlides?.length !== 0 ? (
        <HomeBanner data={homeSlides} />
      ) : (
        <div className="container mt-3">
          <div className="homeBannerSection">
            <img src={homeBannerPlaceholder} className="w-100" />
          </div>
        </div>
      )}

      {context.categoryData?.length !== 0 && (
        <HomeCat catData={context.categoryData} />
      )}

      <section className="homeProducts pb-0">
        <div className="container">
          <div className="row homeProductsRow">
            <div className="col-md-3">
              <div className="sticky">
                {homeSideBanners?.length !== 0 &&
                  homeSideBanners?.map((item, index) => {
                    return (
                      <div className="banner mb-3" key={index}>
                        {item?.subCatId !== null ? (
                          <Link
                            to={`/products/subCat/${item?.subCatId}`}
                            className="box"
                          >
                            <img
                              src={optimizeImg(item?.images[0], 600)}
                              loading="lazy" decoding="async"
                              className="w-100 transition"
                              alt="banner img"
                            />
                          </Link>
                        ) : (
                          <Link
                            to={`/products/category/${item?.catId}`}
                            className="box"
                          >
                            <img
                              src={optimizeImg(item?.images[0], 600)}
                              loading="lazy" decoding="async"
                              className="cursor w-100 transition"
                              alt="banner img"
                            />
                          </Link>
                        )}
                      </div>
                    );
                  })}

              </div>
            </div>

            <div className="col-md-9 productRow">
              <div className="d-flex align-items-center res-flex-column">
                <div className="info" style={{ width: "35%" }}>
                  <h3 className="mb-0 hd">Popular Products</h3>
                  <p className="text-light text-sml mb-0">
                    Do not miss the current offers until the end of March.
                  </p>
                </div>

                <div
                  className="ml-auto d-flex align-items-center justify-content-end res-full"
                  style={{ width: "65%" }}
                >
                  <Tabs
                    value={value}
                    onChange={handleChange}
                    variant="scrollable"
                    scrollButtons="auto"
                    className="filterTabs"
                  >
                    {context.categoryData?.map((item, index) => {
                      return (
                        <Tab
                          className="item"
                          label={item.name}
                          onClick={() => selectCat(item.name)}
                        />
                      );
                    })}
                  </Tabs>
                </div>
              </div>

              <div
                className="product_row w-100 mt-2"
                style={{
                  opacity: `${isLoading === true ? "0.5" : "1"}`,
                }}
              >
                {filterData === null ? (
                  <ProductSkeletonRow />
                ) : filterData.length === 0 ? (
                  emptyRow(`${selectedCat || "these"} products`)
                ) : context.windowWidth > 992 ? (
                  <Swiper
                    slidesPerView={4}
                    spaceBetween={0}
                    navigation={true}
                    slidesPerGroup={context.windowWidth > 992 ? 3 : 1}
                    modules={[Navigation]}
                    className="mySwiper"
                  >
                    {filterData?.length !== 0 &&
                      filterData
                        ?.slice(0)
                        ?.reverse()
                        ?.map((item, index) => {
                          return (
                            <SwiperSlide key={index}>
                              <ProductItem item={item} />
                            </SwiperSlide>
                          );
                        })}

                    <SwiperSlide style={{ opacity: 0 }}>
                      <div className={`productItem`}></div>
                    </SwiperSlide>
                  </Swiper>
                ) : (
                  <div className="productScroller">
                    {filterData?.length !== 0 &&
                      filterData
                        ?.slice(0)
                        ?.reverse()
                        ?.map((item, index) => {
                          return <ProductItem item={item} key={index} />;
                        })}
                  </div>
                )}
              </div>

              <div className="d-flex align-items-center mt-2">
                <div className="info w-75">
                  <h3 className="mb-0 hd">NEW PRODUCTS</h3>
                  <p className="text-light text-sml mb-0">
                    New products with updated stocks.
                  </p>
                </div>
              </div>

              {productsData === null ? (
                <ProductSkeletonRow />
              ) : productsData.products.length === 0 ? (
                emptyRow("new products")
              ) : (
                <div className="product_row productRow2 w-100 mt-4 d-flex productScroller ml-0 mr-0">
                  {productsData.products
                    .slice(0)
                    .reverse()
                    .map((item, index) => {
                      return <ProductItem key={item?._id || index} item={item} />;
                    })}
                </div>
              )}

              {bannerList?.length !== 0 && (
                <Banners data={bannerList} col={3} />
              )}

              <div className="d-flex align-items-center mt-2">
                <div className="info">
                  <h3 className="mb-0 hd">featured products</h3>
                  <p className="text-light text-sml mb-0">
                    Do not miss the current offers until the end of March.
                  </p>
                </div>
              </div>

              {featuredProducts === null ? (
                <ProductSkeletonRow />
              ) : featuredProducts.length === 0 ? (
                emptyRow("featured products")
              ) : (
                <div className="product_row w-100 mt-2">
                  {context.windowWidth > 992 ? (
                    <Swiper
                      slidesPerView={4}
                      spaceBetween={0}
                      navigation={true}
                      slidesPerGroup={context.windowWidth > 992 ? 3 : 1}
                      modules={[Navigation]}
                      className="mySwiper"
                      breakpoints={{
                        300: {
                          slidesPerView: 1,
                          spaceBetween: 5,
                        },
                        400: {
                          slidesPerView: 2,
                          spaceBetween: 5,
                        },
                        600: {
                          slidesPerView: 3,
                          spaceBetween: 5,
                        },
                        750: {
                          slidesPerView: 4,
                          spaceBetween: 5,
                        },
                      }}
                    >
                      {featuredProducts?.length !== 0 &&
                        featuredProducts
                          ?.slice(0)
                          ?.reverse()
                          ?.map((item, index) => {
                            return (
                              <SwiperSlide key={index}>
                                <ProductItem item={item} />
                              </SwiperSlide>
                            );
                          })}

                      <SwiperSlide style={{ opacity: 0 }}>
                        <div className={`productItem`}></div>
                      </SwiperSlide>
                    </Swiper>
                  ) : (
                    <div className="productScroller">
                      {featuredProducts?.length !== 0 &&
                        featuredProducts
                          ?.slice(0)
                          ?.reverse()
                          ?.map((item, index) => {
                            return <ProductItem item={item} key={index} />;
                          })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {bannerList?.length !== 0 && (
            <Banners data={homeBottomBanners} col={3} />
          )}
        </div>
      </section>

      <div className="container">
        {randomCatProducts !== null && (
          <>
            <div className="d-flex align-items-center mt-1 pr-3">
              <div className="info">
                <h3 className="mb-0 hd">{randomCatProducts?.catName}</h3>
                <p className="text-light text-sml mb-0">
                  Do not miss the current offers until the end of March.
                </p>
              </div>

              <Link
                to={`/products/category/${randomCatProducts?.catId}`}
                className="ml-auto"
              >
                <Button className="viewAllBtn">
                  View All <IoIosArrowRoundForward />
                </Button>
              </Link>
            </div>

            {randomCatProducts.products === null ? (
              <ProductSkeletonRow count={5} />
            ) : randomCatProducts.products.length === 0 ? (
              emptyRow(`${randomCatProducts.catName || "these"} products`)
            ) : (
              <div className="product_row w-100 mt-2">
                {context.windowWidth > 992 ? (
                  <Swiper
                    slidesPerView={5}
                    spaceBetween={0}
                    navigation={true}
                    slidesPerGroup={context.windowWidth > 992 ? 3 : 1}
                    modules={[Navigation]}
                    className="mySwiper"
                    breakpoints={{
                      300: {
                        slidesPerView: 1,
                        spaceBetween: 5,
                      },
                      400: {
                        slidesPerView: 2,
                        spaceBetween: 5,
                      },
                      600: {
                        slidesPerView: 4,
                        spaceBetween: 5,
                      },
                      750: {
                        slidesPerView: 5,
                        spaceBetween: 5,
                      },
                    }}
                  >
                    {randomCatProducts?.length !== 0 &&
                      randomCatProducts?.products
                        ?.slice(0)
                        ?.reverse()
                        ?.map((item, index) => {
                          return (
                            <SwiperSlide key={index}>
                              <ProductItem item={item} />
                            </SwiperSlide>
                          );
                        })}

                    <SwiperSlide style={{ opacity: 0 }}>
                      <div className={`productItem`}></div>
                    </SwiperSlide>
                  </Swiper>
                ) : (
                  <div className="productScroller">
                    {randomCatProducts?.length !== 0 &&
                      randomCatProducts?.products
                        ?.slice(0)
                        ?.reverse()
                        ?.map((item, index) => {
                          return <ProductItem item={item} key={index} />;
                        })}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
};

export default Home;
