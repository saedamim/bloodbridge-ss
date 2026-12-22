export const notFound = (req, res) =>
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });

// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  if (!err.status || err.status >= 500) console.error(err); // expected 4xx errors are not logged
  res.status(err.status || 500).json({ message: err.message || "Internal server error" });
};
