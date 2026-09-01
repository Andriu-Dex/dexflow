const isProduction = process.env.NODE_ENV === 'production';

function serializeError(error) {
  if (!(error instanceof Error)) {
    return undefined;
  }

  const serialized = {
    name: error.name
  };

  if (!isProduction) {
    serialized.message = error.message;
    if (error.stack) {
      serialized.stack = error.stack;
    }
  }

  return serialized;
}

function write(level, message, metadata = {}) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...metadata
  };

  const output = isProduction
    ? JSON.stringify(entry)
    : `[${level.toUpperCase()}] ${message}`;
  const method = level === 'error' ? 'error' : level === 'warn' ? 'warn' : 'log';

  if (isProduction || Object.keys(metadata).length === 0) {
    console[method](output);
    return;
  }

  console[method](output, metadata);
}

function info(message, metadata) {
  write('info', message, metadata);
}

function warn(message, metadata) {
  write('warn', message, metadata);
}

function error(message, cause, metadata = {}) {
  const serializedError = serializeError(cause);
  write('error', message, {
    ...metadata,
    ...(serializedError ? { error: serializedError } : {})
  });
}

module.exports = {
  info,
  warn,
  error
};
