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
      if (validatedData.body !== undefined) req.body = validatedData.body;
      if (validatedData.params !== undefined) req.params = validatedData.params;
      if (validatedData.query !== undefined) {
        Object.defineProperty(req, 'query', {
          value: validatedData.query,
          writable: true,
          configurable: true,
          enumerable: true
        });
      }

      next();
    } catch (error) {
      // Pass the ZodError directly to the error handler
      next(error);
    }
  };
}

module.exports = validate;
