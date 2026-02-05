module.exports = (req, res, next) => {

  console.log("🔥 Middleware exécuté pour :", req.originalUrl);

  const start = process.hrtime();

  res.on('finish', () => {
    const diff = process.hrtime(start);
    const ms = diff[0] * 1000 + diff[1] / 1e6;

    console.log({
      route: req.originalUrl,
      method: req.method,
      time_ms: ms.toFixed(2),
      status: res.statusCode
    });
  });

  next();
};
