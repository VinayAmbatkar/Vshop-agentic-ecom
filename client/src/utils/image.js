// Adds Cloudinary delivery transformations so the browser gets a resized,
// compressed, modern-format (WebP/AVIF) image instead of the original upload.
// Non-Cloudinary URLs (local assets, other hosts) are returned unchanged.
export const optimizeImg = (url, width = 600) => {
    if (typeof url !== "string" || !url.includes("res.cloudinary.com") || !url.includes("/upload/")) {
        return url;
    }

    // Skip if a transformation is already present right after /upload/
    if (/\/upload\/[a-z]{1,3}_[^/]+\//.test(url)) {
        return url;
    }

    const transform = `f_auto,q_auto${width ? `,w_${width},c_limit` : ""}`;
    return url.replace("/upload/", `/upload/${transform}/`);
};
