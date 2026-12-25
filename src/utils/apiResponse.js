class ApiResponse {
  constructor(statusCode, message, data = null, pagination = null) {
    this.success = statusCode < 400;
    this.message = message;
    if (data !== null && data !== undefined) {
      this.data = data;
    }
    if (pagination) {
      this.pagination = pagination;
    }
    this.statusCode = statusCode;
  }

  send(res) {
    return res.status(this.statusCode).json({
      success: this.success,
      message: this.message,
      ...(this.data !== undefined && { data: this.data }),
      ...(this.pagination && { pagination: this.pagination })
    });
  }
}

module.exports = ApiResponse;

