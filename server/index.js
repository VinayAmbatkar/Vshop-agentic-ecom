const express = require('express');
const app = express();
const bodyParser = require('body-parser');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv/config');

// Node's built-in resolver fails the Atlas SRV lookup (querySrv ECONNREFUSED)
// on some Windows setups, so use public DNS servers explicitly.
require('dns').setServers(['8.8.8.8', '1.1.1.1']);


// Render / Railway sit behind a proxy: needed for correct client IPs in rate limiting.
app.set('trust proxy', 1);

// CORS_ORIGINS="https://vshop.vercel.app,https://vshop-admin.vercel.app" in production.
// Left unset (local dev), every origin is allowed.
const allowedOrigins = (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
const corsOptions = allowedOrigins.length ? { origin: allowedOrigins } : {};
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

//middleware
app.use(bodyParser.json());
app.use(express.json());


//Routes
const userRoutes = require('./routes/user.js');
const categoryRoutes = require('./routes/categories');
const productRoutes = require('./routes/products');
const imageUploadRoutes = require('./helper/imageUpload.js');
const productWeightRoutes = require('./routes/productWeight.js');
const productRAMSRoutes = require('./routes/productRAMS.js');
const productSIZESRoutes = require('./routes/productSize.js');
const productReviews = require('./routes/productReviews.js');
const cartSchema = require('./routes/cart.js');
const myListSchema = require('./routes/myList.js');
const ordersSchema = require('./routes/orders.js');
const homeBannerSchema = require('./routes/homeBanner.js');
const searchRoutes = require('./routes/search.js');
const bannersSchema = require('./routes/banners.js');
const homeSideBannerSchema = require('./routes/homeSideBanner.js');
const homeBottomBannerSchema = require('./routes/homeBottomBanner.js');
const agentRoutes = require('./routes/agent.js');
const rateLimit = require('express-rate-limit');
const rag = require('./rag/retriever');

// Every agent message costs model tokens, so cap it per IP.
const agentLimiter = rateLimit({ windowMs: 60 * 1000, limit: 15, standardHeaders: 'draft-7', legacyHeaders: false,
    message: { msg: 'Too many messages. Please wait a minute and try again.' } });
const searchLimiter = rateLimit({ windowMs: 60 * 1000, limit: 60, standardHeaders: 'draft-7', legacyHeaders: false,
    message: { msg: 'Too many searches. Please slow down.' } });

app.get('/healthz', (req, res) => res.json({ ok: true, db: mongoose.connection.readyState === 1, rag: rag.status(), llm: agentRoutes.llmStatus }));

app.use("/api/user",userRoutes);
app.use("/uploads",express.static("uploads"));
app.use(`/api/category`, categoryRoutes);
app.use(`/api/products`, productRoutes);
app.use(`/api/imageUpload`, imageUploadRoutes);
app.use(`/api/productWeight`, productWeightRoutes);
app.use(`/api/productRAMS`, productRAMSRoutes);
app.use(`/api/productSIZE`, productSIZESRoutes);
app.use(`/api/productReviews`, productReviews);
app.use(`/api/cart`, cartSchema);
app.use(`/api/my-list`, myListSchema);
app.use(`/api/orders`, ordersSchema);
app.use(`/api/homeBanner`, homeBannerSchema);
app.use(`/api/search`, searchLimiter, searchRoutes);
app.use(`/api/banners`, bannersSchema);
app.use(`/api/homeSideBanners`, homeSideBannerSchema);
app.use(`/api/homeBottomBanners`, homeBottomBannerSchema);
app.use(`/api/agent`, agentLimiter, agentRoutes);



//Database
mongoose.connect(process.env.CONNECTION_STRING)
    .then(() => {
        console.log('Database Connection is ready...');
        //Server
        const port = process.env.PORT || 4000;
        app.listen(port, () => {
            console.log(`server is running http://localhost:${port}`);
        })
        // Build the product embedding index in the background (first run downloads the model).
        // Started a few seconds after boot so the first page loads aren't queued behind it.
        setTimeout(() => {
            rag.ensureFresh({ force: true }).then(() => console.log('rag: index ready', rag.status()));
        }, 5000);
        // Check the chat model once so a bad key or retired model is obvious in the logs.
        agentRoutes.checkLLM();
    })
    .catch((err) => {
        console.log(err);
    })
