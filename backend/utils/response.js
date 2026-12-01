/**
 * Standard response helpers
 */

function sendSuccess(res, message, data = null, statusCode = 200) {
  const response = { status: 'success', message };
  if (data !== null) response.data = data;
  return res.status(statusCode).json(response);
}

function sendError(res, message, statusCode = 400, errors = null) {
  const response = { status: 'error', message };
  if (errors !== null) response.errors = errors;
  return res.status(statusCode).json(response);
}

module.exports = { sendSuccess, sendError };
