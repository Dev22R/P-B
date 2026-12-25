const auditLogsService = require('./auditLogs.service');
const ApiResponse = require('../../utils/apiResponse');

const getAllAuditLogs = async (req, res, next) => {
  try {
    const result = await auditLogsService.getAllAuditLogs(req.query);
    new ApiResponse(
      200,
      'Audit logs fetched successfully',
      result.auditLogs,
      result.pagination
    ).send(res);
  } catch (error) {
    next(error);
  }
};

const getAuditLogById = async (req, res, next) => {
  try {
    const logDetails = await auditLogsService.getAuditLogById(req.params.id);
    new ApiResponse(
      200,
      'Audit log details fetched successfully',
      logDetails
    ).send(res);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAllAuditLogs,
  getAuditLogById
};

