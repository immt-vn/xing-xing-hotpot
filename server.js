
const express = require("express");
const path = require("path");

const app = express();
const PORT = 3000;

// Process JSON requests
app.use(express.json());

// Serve HTML, CSS, JavaScript and images
app.use(express.static(
    path.join(__dirname, "public")
));

// First REST API
app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        restaurant: "XING XING 星星",
        message: "Xing Xing API is running"
    });
});

// Start the server
app.listen(PORT, () => {
    console.log(
        `Xing Xing is running at http://localhost:${PORT}`
    );
});
