/**
 * 文件上传路由 - 本地存储模式
 */

const express = require('express');
const {
  uploadSingleFile,
  uploadMultipleFiles,
  getFileDetails,
  removeFile,
  getStats,
  cleanup,
  serveFile,
  getUserStorage
} = require('../controllers/uploadController');

const router = express.Router();

router.get('/storage', getUserStorage);
router.post('/single', uploadSingleFile);
router.post('/image', uploadSingleFile);
router.post('/multiple', uploadMultipleFiles);
router.get('/files/:filename', serveFile);
router.get('/info/:filename', getFileDetails);
router.delete('/:filename', removeFile);
router.get('/stats', getStats);
router.post('/cleanup', cleanup);

module.exports = router;
