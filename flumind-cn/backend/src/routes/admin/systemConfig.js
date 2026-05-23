/**
 * 系统配置管理路由
 * 管理员可以通过后台界面管理系统配置
 */

const express = require('express');
const router = express.Router();
const fs = require('fs').promises;
const path = require('path');
const multer = require('multer');

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 10 * 1024 * 1024
    }
});

/**
 * 获取首页提示文本配置
 * GET /api/admin/system-config/hint-text
 */
router.get('/hint-text', async (req, res) => {
    try {
        // 从 index.html 中读取当前的提示文本
        const indexPath = path.join(__dirname, '../../../../frontend/index.html');
        const content = await fs.readFile(indexPath, 'utf8');
        
        // 提取 hint 文本
        const hintMatch = content.match(/<span class="hint">(.*?)<\/span>/s);
        let text = '';
        let link = '';
        
        if (hintMatch) {
            const hintContent = hintMatch[1];
            // 提取链接
            const linkMatch = hintContent.match(/href="([^"]+)"/);
            if (linkMatch) {
                link = linkMatch[1];
            }
            // 提取纯文本（移除 HTML 标签）
            text = hintContent.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
            // 移除链接文本部分
            text = text.replace(/💡快捷键列表/, '').trim();
        }
        
        res.json({
            success: true,
            data: { text, link }
        });
    } catch (error) {
        console.error('获取提示文本失败:', error);
        res.json({
            success: false,
            error: error.message
        });
    }
});

/**
 * 保存首页提示文本配置
 * POST /api/admin/system-config/hint-text
 */
router.post('/hint-text', async (req, res) => {
    try {
        const { text, link } = req.body;
        
        if (!text) {
            return res.json({
                success: false,
                error: 'Text is required'
            });
        }
        
        // 读取 index.html
        const indexPath = path.join(__dirname, '../../../../frontend/index.html');
        let content = await fs.readFile(indexPath, 'utf8');
        
        // 构建新的 hint HTML
        let newHint = text;
        if (link) {
            newHint += ` | <a href="${link}" target="_blank" style="color: inherit; text-decoration: none;">💡快捷键列表</a>`;
        }
        
        // 替换 hint 内容
        content = content.replace(
            /<span class="hint">.*?<\/span>/s,
            `<span class="hint">${newHint}</span>`
        );
        
        // 保存文件
        await fs.writeFile(indexPath, content, 'utf8');
        
        res.json({
            success: true,
            message: 'Hint text saved successfully'
        });
    } catch (error) {
        console.error('保存提示文本失败:', error);
        res.json({
            success: false,
            error: error.message
        });
    }
});

/**
 * 上传推广海报
 * POST /api/admin/system-config/poster
 */
router.post('/poster', upload.single('poster'), async (req, res) => {
    try {
        if (!req.file) {
            return res.json({
                success: false,
                error: 'No file uploaded'
            });
        }
        
        // 保存到前端 images 目录
        const posterPath = path.join(__dirname, '../../../../frontend/images/referral-poster.png');
        await fs.writeFile(posterPath, req.file.buffer);
        
        res.json({
            success: true,
            message: 'Poster uploaded successfully'
        });
    } catch (error) {
        console.error('上传海报失败:', error);
        res.json({
            success: false,
            error: error.message
        });
    }
});

/**
 * 上传打赏二维码
 * POST /api/admin/system-config/donation-qrcode
 */
router.post('/donation-qrcode', upload.single('qrcode'), async (req, res) => {
    try {
        if (!req.file) {
            return res.json({
                success: false,
                error: 'No file uploaded'
            });
        }
        
        // 验证文件类型
        const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/svg+xml'];
        if (!allowedTypes.includes(req.file.mimetype)) {
            return res.json({
                success: false,
                error: 'Invalid file type. Only PNG, JPG, and SVG are allowed.'
            });
        }
        
        // 根据文件类型确定扩展名
        let ext = '.png';
        if (req.file.mimetype === 'image/jpeg' || req.file.mimetype === 'image/jpg') {
            ext = '.jpg';
        } else if (req.file.mimetype === 'image/svg+xml') {
            ext = '.svg';
        }
        
        // 保存到前端 images 目录
        const qrcodePath = path.join(__dirname, `../../../../frontend/images/donation-qrcode${ext}`);
        await fs.writeFile(qrcodePath, req.file.buffer);
        
        // 如果上传的不是 SVG,删除旧的 SVG 占位文件
        if (ext !== '.svg') {
            const svgPath = path.join(__dirname, '../../../../frontend/images/donation-qrcode.svg');
            try {
                await fs.unlink(svgPath);
            } catch (err) {
                // 文件可能不存在,忽略错误
            }
        }
        
        res.json({
            success: true,
            message: 'Donation QR code uploaded successfully',
            data: {
                filename: `donation-qrcode${ext}`
            }
        });
    } catch (error) {
        console.error('上传打赏二维码失败:', error);
        res.json({
            success: false,
            error: error.message
        });
    }
});

module.exports = router;
