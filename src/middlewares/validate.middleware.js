function validate(schema) {
  return (req, res, next) => {
    try {
      // Parse against schema (query, params, body)
      const validatedData = schema.parse({
        body: req.body,
        query: req.query,
        params: req.params,
      });

      // Replace req properties with validated ones (removes unknown properties)
      req.body = validatedData.body || req.body;
      req.query = validatedData.query || req.query;
      req.params = validatedData.params || req.params;

      next();
    } catch (error) {
      // Pass the ZodError directly to the error handler
      next(error);
    }
  };
}

module.exports = validate;
