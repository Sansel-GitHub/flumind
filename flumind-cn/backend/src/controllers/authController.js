/**
 * 认证控制器
 * 处理用户注册、登录、登出等认证相关操作
 */

const { User } = require('../models');
const { generateAuthResponse } = require('../config/jwt');
const { validatePasswordStrength } = require('../utils/crypto');
const referralService = require('../services/referralService');

/**
 * 用户注册
 */
async function register(req, res) {
  try {
    const { email, password, referralCode } = req.body;

    // 输入验证
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_FIELDS',
          message: '邮箱和密码不能为空'
        }
      });
    }

    // 邮箱格式验证
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_EMAIL',
          message: '邮箱格式无效'
        }
      });
    }

    // 密码长度验证（简化版，只检查长度）
    if (!password || password.length < 6) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'WEAK_PASSWORD',
          message: '密码长度至少为 6 个字符'
        }
      });
    }

    // 检查邮箱是否已存在
    const existingUser = await User.findByEmail(email);
    if (existingUser) {
      return res.status(409).json({
        success: false,
        error: {
          code: 'EMAIL_EXISTS',
          message: '该邮箱已被注册'
        }
      });
    }

    // 创建用户
    const user = await User.createUser({ email, password });

    // 处理邀请码（如果提供）
    let referralInfo = null;
    if (referralCode) {
      try {
        // 处理邀请注册
        await referralService.handleRefereeRegistration(referralCode, user.id);
        
        referralInfo = {
          inviterRewarded: true,
          bonusStorage: 10 * 1024 * 1024 // 10MB
        };
        
        console.log(`[Register] 邀请注册成功: 新用户 ${user.id} 使用邀请码 ${referralCode}`);
      } catch (error) {
        // 邀请处理失败，记录日志但不影响注册
        console.error('[Register] 处理邀请失败:', error);
      }
    }

    // 生成认证响应
    const authResponse = generateAuthResponse(user);

    // 添加邀请信息到响应
    if (referralInfo) {
      authResponse.referralInfo = referralInfo;
    }

    res.status(201).json({
      success: true,
      message: '注册成功',
      data: authResponse
    });

  } catch (error) {
    console.error('用户注册错误:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'REGISTRATION_ERROR',
        message: '注册过程中发生错误'
      }
    });
  }
}

/**
 * 用户登录
 */
async function login(req, res) {
  try {
    const { email, password } = req.body;

    // 输入验证
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_CREDENTIALS',
          message: '邮箱和密码不能为空'
        }
      });
    }

    // 查找用户
    const user = await User.findByEmail(email);
    if (!user) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_CREDENTIALS',
          message: '邮箱或密码错误'
        }
      });
    }

    // 验证密码
    const isPasswordValid = await user.validatePassword(password);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_CREDENTIALS',
          message: '邮箱或密码错误'
        }
      });
    }

    // 生成认证响应
    const authResponse = generateAuthResponse(user);

    res.json({
      success: true,
      message: '登录成功',
      data: authResponse
    });

  } catch (error) {
    console.error('用户登录错误:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'LOGIN_ERROR',
        message: '登录过程中发生错误'
      }
    });
  }
}

/**
 * 获取当前用户信息
 */
async function getCurrentUser(req, res) {
  try {
    // 用户信息已通过认证中间件添加到 req.user
    const user = req.user;

    res.json({
      success: true,
      data: {
        user: user.toSafeJSON()
      }
    });

  } catch (error) {
    console.error('获取用户信息错误:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'GET_USER_ERROR',
        message: '获取用户信息时发生错误'
      }
    });
  }
}

/**
 * 刷新令牌
 */
async function refreshToken(req, res) {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_REFRESH_TOKEN',
          message: '缺少刷新令牌'
        }
      });
    }

    // 验证刷新令牌
    let decoded;
    try {
      const { verifyToken } = require('../config/jwt');
      decoded = verifyToken(refreshToken);
    } catch (error) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'INVALID_REFRESH_TOKEN',
          message: '无效的刷新令牌'
        }
      });
    }

    // 查找用户
    const user = await User.findByPk(decoded.id);
    if (!user) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'USER_NOT_FOUND',
          message: '用户不存在'
        }
      });
    }

    // 生成新的认证响应
    const authResponse = generateAuthResponse(user);

    res.json({
      success: true,
      message: '令牌刷新成功',
      data: authResponse
    });

  } catch (error) {
    console.error('刷新令牌错误:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'REFRESH_TOKEN_ERROR',
        message: '刷新令牌时发生错误'
      }
    });
  }
}

/**
 * 用户登出
 */
async function logout(req, res) {
  try {
    // 在实际应用中，可以将令牌加入黑名单
    // 这里简单返回成功响应
    res.json({
      success: true,
      message: '登出成功'
    });

  } catch (error) {
    console.error('用户登出错误:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'LOGOUT_ERROR',
        message: '登出过程中发生错误'
      }
    });
  }
}

/**
 * 修改密码
 */
async function changePassword(req, res) {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = req.user;

    // 输入验证
    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_PASSWORDS',
          message: '当前密码和新密码不能为空'
        }
      });
    }

    // 验证当前密码
    const isCurrentPasswordValid = await user.validatePassword(currentPassword);
    if (!isCurrentPasswordValid) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_CURRENT_PASSWORD',
          message: '当前密码错误'
        }
      });
    }

    // 验证新密码强度
    const passwordValidation = validatePasswordStrength(newPassword);
    if (!passwordValidation.isValid) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'WEAK_NEW_PASSWORD',
          message: '新密码强度不足',
          details: {
            feedback: passwordValidation.feedback,
            score: passwordValidation.score
          }
        }
      });
    }

    // 检查新密码是否与当前密码相同
    const isSamePassword = await user.validatePassword(newPassword);
    if (isSamePassword) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'SAME_PASSWORD',
          message: '新密码不能与当前密码相同'
        }
      });
    }

    // 更新密码
    user.password = newPassword; // 会在 beforeUpdate hook 中自动加密
    await user.save();

    res.json({
      success: true,
      message: '密码修改成功'
    });

  } catch (error) {
    console.error('修改密码错误:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'CHANGE_PASSWORD_ERROR',
        message: '修改密码时发生错误'
      }
    });
  }
}

/**
 * 更新用户信息
 */
async function updateProfile(req, res) {
  try {
    const user = req.user;
    const { email } = req.body;

    // 如果要更新邮箱
    if (email && email !== user.email) {
      // 验证邮箱格式
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_EMAIL',
            message: '邮箱格式无效'
          }
        });
      }

      // 检查邮箱是否已被其他用户使用
      const existingUser = await User.findByEmail(email);
      if (existingUser && existingUser.id !== user.id) {
        return res.status(409).json({
          success: false,
          error: {
            code: 'EMAIL_EXISTS',
            message: '该邮箱已被其他用户使用'
          }
        });
      }

      user.email = email.toLowerCase();
    }

    await user.save();

    res.json({
      success: true,
      message: '用户信息更新成功',
      data: {
        user: user.toSafeJSON()
      }
    });

  } catch (error) {
    console.error('更新用户信息错误:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'UPDATE_PROFILE_ERROR',
        message: '更新用户信息时发生错误'
      }
    });
  }
}

module.exports = {
  register,
  login,
  getCurrentUser,
  refreshToken,
  logout,
  changePassword,
  updateProfile
};