/**
 * AI 调试面板（结构化版本）
 * 右侧悬浮面板，实时显示 AI 执行全链路数据
 * 支持两种消息：ai_log（旧版扁平日志）和 ai_debug_log（新版结构化数据）
 * 仅管理员或 debug 模式可见
 */

import { ServiceLocator } from './core/service-locator.js';
import { ADMIN_EMAILS, isAdminUser } from './config/app.config.js';

(function () {
  // ===== 数据模型 =====
  class ExecutionRecord {
    constructor(executionId) {
      this.executionId = executionId;
      this.phases = {};        // { init: payload, context: payload, ... }
      this.phaseOrder = [];    // 按到达顺序记录 phase 名
      this.status = 'running'; // running | success | error
      this.startTime = Date.now();
      this.endTime = null;
    }
    addPhase(phase, payload) {
      if (!this.phases[phase]) {
        this.phaseOrder.push(phase);
      }
      // poll_progress 追加到数组
      if (phase === 'poll_progress') {
        if (!Array.isArray(this.phases[phase])) {
          this.phases[phase] = [];
        }
        this.phases[phase].push(payload);
      } else {
        this.phases[phase] = payload;
      }
      if (phase === 'complete') {
        this.status = 'success';
        this.endTime = Date.now();
      }
      if (phase === 'error') {
        this.status = 'error';
        this.endTime = Date.now();
      }
    }
    get duration() {
      const end = this.endTime || Date.now();
      return ((end - this.startTime) / 1000).toFixed(1);
    }
  }

  // ===== 面板状态 =====
  const MAX_RECORDS = 20;
  const state = {
    records: [],       // ExecutionRecord[]
    isOpen: false,
    expandedRecords: new Set(),  // 展开的 executionId
    expandedPhases: new Set(),   // 展开的 "execId:phase"
    flatLogs: []       // 旧版 ai_log 扁平日志
  };

  // ===== 注入样式 =====
  const style = document.createElement('style');
  style.textContent = `
    #ai-debug-panel {
      position: fixed;
      top: 60px;
      left: 0;
      width: 400px;
      height: calc(100vh - 80px);
      background: #0f1117;
      border-right: 1px solid #2a2d3a;
      border-radius: 0 12px 12px 0;
      display: flex;
      flex-direction: column;
      z-index: 9999;
      font-family: 'SF Mono', 'Fira Code', 'Consolas', monospace;
      font-size: 12px;
      transform: translateX(-100%);
      transition: transform 0.25s ease;
      box-shadow: 4px 0 24px rgba(0,0,0,0.4);
    }
    #ai-debug-panel.open { transform: translateX(0); }
    #ai-debug-toggle {
      position: fixed;
      top: 50%;
      left: 0;
      transform: translateY(-50%);
      width: 28px;
      height: 64px;
      background: #1a1d2e;
      border: 1px solid #2a2d3a;
      border-left: none;
      border-radius: 0 8px 8px 0;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 10000;
      color: #6b7280;
      transition: background 0.2s, color 0.2s;
      writing-mode: vertical-rl;
      font-size: 11px;
      letter-spacing: 1px;
    }
    #ai-debug-toggle:hover { background: #252840; color: #a5b4fc; }
    #ai-debug-toggle.has-new { color: #4ade80; animation: togglePulse 1.5s ease infinite; }
    @keyframes togglePulse { 0%,100%{color:#4ade80;} 50%{color:#22c55e;} }
    .ai-debug-header {
      padding: 10px 14px;
      border-bottom: 1px solid #2a2d3a;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-shrink: 0;
    }
    .ai-debug-title {
      color: #e2e8f0;
      font-weight: 600;
      font-size: 13px;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .ai-debug-dot {
      width: 7px; height: 7px;
      border-radius: 50%;
      background: #4ade80;
      animation: dotPulse 2s infinite;
    }
    @keyframes dotPulse { 0%,100%{opacity:1;} 50%{opacity:0.3;} }
    .ai-debug-actions { display: flex; gap: 6px; }
    .ai-debug-btn {
      background: none;
      border: 1px solid #2a2d3a;
      color: #6b7280;
      border-radius: 4px;
      padding: 2px 8px;
      cursor: pointer;
      font-size: 11px;
      transition: all 0.15s;
    }
    .ai-debug-btn:hover { border-color: #4a5568; color: #a0aec0; }
    .ai-debug-body {
      flex: 1;
      overflow-y: auto;
      padding: 6px 0;
    }
    .ai-debug-body::-webkit-scrollbar { width: 4px; }
    .ai-debug-body::-webkit-scrollbar-track { background: transparent; }
    .ai-debug-body::-webkit-scrollbar-thumb { background: #2a2d3a; border-radius: 2px; }
    .ai-debug-empty {
      color: #4a5568;
      text-align: center;
      padding: 40px 16px;
      line-height: 1.8;
    }
    /* 执行记录 */
    .exec-record {
      border-bottom: 1px solid #1a1d2e;
    }
    .exec-record-header {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 8px 12px;
      cursor: pointer;
      color: #cbd5e1;
      transition: background 0.15s;
      user-select: none;
    }
    .exec-record-header:hover { background: #1a1d2e; }
    .exec-arrow { font-size: 10px; color: #4a5568; transition: transform 0.2s; width: 12px; }
    .exec-arrow.open { transform: rotate(90deg); }
    .exec-id { color: #6b7280; font-size: 10px; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .exec-duration { color: #94a3b8; font-size: 10px; margin-left: auto; }
    .exec-status { font-size: 12px; }
    .exec-phases { padding: 0 0 4px 20px; display: none; }
    .exec-phases.open { display: block; }
    /* 阶段行 */
    .phase-row {
      padding: 4px 12px 4px 8px;
      cursor: pointer;
      display: flex;
      align-items: flex-start;
      gap: 6px;
      transition: background 0.1s;
      border-radius: 4px;
      margin: 1px 4px;
    }
    .phase-row:hover { background: #1a1d2e; }
    .phase-arrow { font-size: 9px; color: #4a5568; width: 10px; margin-top: 2px; transition: transform 0.2s; }
    .phase-arrow.open { transform: rotate(90deg); }
    .phase-label {
      font-size: 10px;
      padding: 1px 6px;
      border-radius: 3px;
      font-weight: 600;
      white-space: nowrap;
    }
    .phase-label.init    { background: #1e3a5f; color: #60a5fa; }
    .phase-label.context { background: #1e3a5f; color: #60a5fa; }
    .phase-label.prompt  { background: #312e81; color: #a78bfa; }
    .phase-label.path    { background: #1c1917; color: #fb923c; }
    .phase-label.api_request  { background: #14532d; color: #4ade80; }
    .phase-label.api_response { background: #14532d; color: #4ade80; }
    .phase-label.poll_progress { background: #451a03; color: #fbbf24; }
    .phase-label.stream  { background: #312e81; color: #a78bfa; }
    .phase-label.error   { background: #450a0a; color: #f87171; }
    .phase-label.complete { background: #14532d; color: #4ade80; }
    /* 工作流专属 phase */
    .phase-label.workflow_input { background: #1e3a5f; color: #38bdf8; }
    .phase-label.workflow_node  { background: #1a2e44; color: #7dd3fc; }
    .phase-label.workflow_card  { background: #14532d; color: #86efac; }
    .phase-summary { color: #94a3b8; font-size: 11px; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .phase-detail {
      display: none;
      padding: 6px 8px 6px 26px;
      margin: 2px 4px;
      background: #161822;
      border-radius: 4px;
      color: #94a3b8;
      font-size: 11px;
      line-height: 1.6;
      word-break: break-all;
      white-space: pre-wrap;
    }
    .phase-detail.open { display: block; }
    .phase-detail .copy-btn {
      display: inline-block;
      background: #252840;
      border: 1px solid #2a2d3a;
      color: #a5b4fc;
      border-radius: 3px;
      padding: 1px 6px;
      cursor: pointer;
      font-size: 10px;
      margin-left: 6px;
      transition: all 0.15s;
    }
    .phase-detail .copy-btn:hover { background: #312e81; border-color: #4338ca; }
    .phase-detail .kv { margin: 2px 0; }
    .phase-detail .kv-key { color: #6b7280; }
    .phase-detail .kv-val { color: #e2e8f0; }
    .phase-detail pre {
      background: #0d0f16;
      border: 1px solid #1e2030;
      border-radius: 4px;
      padding: 6px 8px;
      margin: 4px 0;
      max-height: 200px;
      overflow-y: auto;
      color: #cbd5e1;
      font-size: 11px;
      white-space: pre-wrap;
      word-break: break-all;
    }
    /* 进度条 */
    .poll-bar-wrap {
      background: #1a1d2e;
      border-radius: 3px;
      height: 6px;
      margin: 4px 0;
      overflow: hidden;
    }
    .poll-bar {
      height: 100%;
      background: linear-gradient(90deg, #fbbf24, #f59e0b);
      border-radius: 3px;
      transition: width 0.3s ease;
    }
    /* 旧版扁平日志区域 */
    .flat-log-section { border-top: 1px solid #2a2d3a; margin-top: 4px; padding-top: 4px; }
    .flat-log-item {
      padding: 4px 14px;
      animation: fadeIn 0.2s ease;
    }
    @keyframes fadeIn { from{opacity:0;transform:translateY(4px);} to{opacity:1;transform:translateY(0);} }
    .flat-log-meta { display: flex; align-items: center; gap: 6px; margin-bottom: 2px; }
    .flat-log-time { color: #4a5568; font-size: 10px; }
    .flat-log-step {
      font-size: 10px;
      padding: 1px 6px;
      border-radius: 3px;
      font-weight: 600;
    }
    .flat-log-step.info    { background: #1e3a5f; color: #60a5fa; }
    .flat-log-step.success { background: #14532d; color: #4ade80; }
    .flat-log-step.warn    { background: #451a03; color: #fb923c; }
    .flat-log-step.error   { background: #450a0a; color: #f87171; }
    .flat-log-content { color: #cbd5e1; line-height: 1.5; word-break: break-all; white-space: pre-wrap; }
    .ai-stream-cursor { color: #60a5fa; animation: blink 0.8s step-end infinite; }
    @keyframes blink { 0%,100%{opacity:1;} 50%{opacity:0;} }
    .ai-stream-content { color: #cbd5e1; line-height: 1.6; white-space: pre-wrap; word-break: break-all; max-height: 300px; overflow-y: auto; }
  `;
  document.head.appendChild(style);


  // ===== 注入 HTML =====
  const toggle = document.createElement('div');
  toggle.id = 'ai-debug-toggle';
  toggle.title = 'AI 日志面板';
  toggle.textContent = 'AI 日志';

  const panel = document.createElement('div');
  panel.id = 'ai-debug-panel';
  panel.innerHTML = `
    <div class="ai-debug-header">
      <div class="ai-debug-title">
        <div class="ai-debug-dot"></div>
        AI 日志
      </div>
      <div class="ai-debug-actions">
        <button class="ai-debug-btn" id="ai-debug-clear">清空</button>
        <button class="ai-debug-btn" id="ai-debug-close">✕</button>
      </div>
    </div>
    <div class="ai-debug-body" id="ai-debug-body">
      <div class="ai-debug-empty">等待 AI 执行...<br>执行 AI 卡片后日志将在此显示</div>
    </div>
  `;

  document.body.appendChild(toggle);
  document.body.appendChild(panel);

  // ===== 面板开关 =====
  function togglePanel() {
    state.isOpen = !state.isOpen;
    panel.classList.toggle('open', state.isOpen);
    toggle.classList.remove('has-new');
  }
  toggle.addEventListener('click', togglePanel);
  document.getElementById('ai-debug-close').addEventListener('click', togglePanel);
  document.getElementById('ai-debug-clear').addEventListener('click', () => {
    state.records = [];
    state.flatLogs = [];
    state.expandedRecords.clear();
    state.expandedPhases.clear();
    renderAll();
  });

  // ===== 工具函数 =====
  function esc(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function copyText(text) {
    navigator.clipboard.writeText(text).then(() => {
      // 简单反馈
    }).catch(() => {
      // 降级：textarea 复制
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    });
  }

  // 阶段中文名映射
  const PHASE_NAMES = {
    init: '初始化',
    context: '上下文收集',
    prompt: '提示词构建',
    path: '路径判断',
    api_request: 'API 请求',
    api_response: 'API 响应',
    poll_progress: '即梦轮询',
    cdn_transfer: '七牛云转存',
    stream: '流式输出',
    error: '错误',
    complete: '完成',
    // 工作流专属
    workflow_input: '工作流输入',
    workflow_node: 'Dify 节点',
    workflow_card: '卡片推送'
  };

  // 状态图标
  function statusIcon(status) {
    if (status === 'success') return '✅';
    if (status === 'error') return '❌';
    return '⏳';
  }

  // ===== 渲染函数 =====
  function renderAll() {
    const body = document.getElementById('ai-debug-body');
    if (state.records.length === 0 && state.flatLogs.length === 0) {
      body.innerHTML = '<div class="ai-debug-empty">等待 AI 执行...<br>执行 AI 卡片后日志将在此显示</div>';
      return;
    }

    let html = '';

    // 渲染结构化记录（新版）
    for (let i = state.records.length - 1; i >= 0; i--) {
      const rec = state.records[i];
      html += renderRecord(rec);
    }

    // 渲染旧版扁平日志
    if (state.flatLogs.length > 0) {
      html += '<div class="flat-log-section">';
      for (const log of state.flatLogs) {
        html += renderFlatLog(log);
      }
      html += '</div>';
    }

    body.innerHTML = html;
    bindEvents(body);
    body.scrollTop = 0;
  }

  function renderRecord(rec) {
    const isExpanded = state.expandedRecords.has(rec.executionId);
    const shortId = rec.executionId.substring(0, 20) + '...';
    const arrow = isExpanded ? '▼' : '▶';

    let phasesHtml = '';
    for (const phase of rec.phaseOrder) {
      phasesHtml += renderPhase(rec.executionId, phase, rec.phases[phase]);
    }

    return `
      <div class="exec-record" data-exec-id="${esc(rec.executionId)}">
        <div class="exec-record-header" data-toggle-record="${esc(rec.executionId)}">
          <span class="exec-arrow ${isExpanded ? 'open' : ''}">${arrow}</span>
          <span class="exec-id" title="${esc(rec.executionId)}">${esc(shortId)}</span>
          <span class="exec-duration">${rec.duration}s</span>
          <span class="exec-status">${statusIcon(rec.status)}</span>
        </div>
        <div class="exec-phases ${isExpanded ? 'open' : ''}">
          ${phasesHtml}
        </div>
      </div>
    `;
  }

  function renderPhase(execId, phase, payload) {
    const key = `${execId}:${phase}`;
    const isExpanded = state.expandedPhases.has(key);
    const arrow = isExpanded ? '▼' : '▶';
    const label = PHASE_NAMES[phase] || phase;
    const summary = getPhaseSummary(phase, payload);

    return `
      <div class="phase-row" data-toggle-phase="${esc(key)}">
        <span class="phase-arrow ${isExpanded ? 'open' : ''}">${arrow}</span>
        <span class="phase-label ${phase}">${esc(label)}</span>
        <span class="phase-summary">${esc(summary)}</span>
      </div>
      <div class="phase-detail ${isExpanded ? 'open' : ''}" data-phase-detail="${esc(key)}">
        ${renderPhaseDetail(phase, payload)}
      </div>
    `;
  }

  // 阶段摘要（一行简述）
  function getPhaseSummary(phase, payload) {
    if (!payload) return '';
    switch (phase) {
      case 'init':
        return payload.cardTitle || payload.cardId?.substring(0, 8) || '';
      case 'context':
        if (payload.skippedHeavyContext) {
          return `⚡ 轻量模式, 上游 ${payload.upstreamTexts?.length || 0} 条`;
        }
        return `质量分 ${payload.qualityScore || '?'}, 上游 ${payload.upstreamTexts?.length || 0} 条`;
      case 'prompt':
        return payload.skipped ? `已跳过（${payload.rawPromptLength || 0} 字原始）` : `${payload.fullPromptLength || 0} 字`;
      case 'path':
        return `${payload.result || '?'} → ${payload.targetService || ''}`;
      case 'api_request':
        return `${payload.service || ''} ${payload.action || ''}`;
      case 'api_response':
        return `${payload.statusCode || ''} ${payload.duration ? payload.duration + 'ms' : ''}`;
      case 'poll_progress':
        if (Array.isArray(payload) && payload.length > 0) {
          const last = payload[payload.length - 1];
          return `${last.pollIndex}/${last.maxPolls} → ${last.status}`;
        }
        return '';
      case 'cdn_transfer':
        if (payload.event === 'done') return `✅ ${payload.imageCount} 张, ${payload.duration}ms`;
        if (payload.event === 'error') return `❌ ${payload.message || '失败'}`;
        if (payload.event === 'start') return `⏳ ${payload.imageCount} 张转存中...`;
        return payload.event || '';
      case 'stream':
        return payload.event || '';
      case 'error':
        return payload.message || payload.errorType || '';
      case 'complete':
        return `${payload.totalDuration ? (payload.totalDuration / 1000).toFixed(1) + 's' : ''} ${payload.resultSummary || ''}`;
      // 工作流专属
      case 'workflow_input':
        return `${payload.workflowName || ''} · ${Object.keys(payload.inputs || {}).length} 个参数`;
      case 'workflow_node':
        if (payload.event === 'start') return `⏳ ${payload.nodeTitle || payload.nodeId} 开始`;
        if (payload.event === 'finished') return `✅ ${payload.nodeTitle || payload.nodeId} 完成`;
        return payload.nodeTitle || payload.nodeId || '';
      case 'workflow_card':
        if (payload.event === 'ready') return `✅ ${payload.directionName || ''} · ${payload.cardsCount} 张卡片就绪`;
        if (payload.event === 'batch_ready') return `✅ 共 ${payload.cardsCount} 张卡片生成完成`;
        return payload.event || '';
      default:
        return '';
    }
  }


  // 阶段详情渲染
  function renderPhaseDetail(phase, payload) {
    if (!payload) return '<span style="color:#4a5568">无数据</span>';
    switch (phase) {
      case 'init':
        return `
          <div class="kv"><span class="kv-key">卡片ID: </span><span class="kv-val">${esc(payload.cardId || '')}</span></div>
          <div class="kv"><span class="kv-key">画板ID: </span><span class="kv-val">${esc(payload.boardId || '')}</span></div>
          <div class="kv"><span class="kv-key">标题: </span><span class="kv-val">${esc(payload.cardTitle || '')}</span></div>
          <div class="kv"><span class="kv-key">内联图片: </span><span class="kv-val">${payload.hasInlineImages ? payload.inlineImageCount + ' 张' : '无'}</span></div>
          ${payload.prompt ? `<div class="kv"><span class="kv-key">原始提示词:</span></div><pre>${esc(payload.prompt)}</pre>` : ''}
        `;

      case 'context':
        let ctxHtml = '';
        if (payload.skippedHeavyContext) {
          ctxHtml += `<div class="kv"><span class="kv-key" style="color:#fbbf24">⚡ 轻量模式</span><span class="kv-val"> — 跳过向量记忆/历史检索，仅使用关联节点</span></div>`;
        }
        if (payload.nodeAnalysis) {
          const na = payload.nodeAnalysis;
          ctxHtml += `<div class="kv"><span class="kv-key">摘要: </span><span class="kv-val">${esc(na.contextSummary || '')}</span></div>`;
          if (na.parents?.length) {
            ctxHtml += `<div class="kv"><span class="kv-key">上级节点: </span><span class="kv-val">${na.parents.map(p => esc(p.title)).join(', ')}</span></div>`;
          }
          if (na.children?.length) {
            ctxHtml += `<div class="kv"><span class="kv-key">下级节点: </span><span class="kv-val">${na.children.map(c => esc(c.title)).join(', ')}</span></div>`;
          }
          if (na.siblings?.length) {
            ctxHtml += `<div class="kv"><span class="kv-key">兄弟节点: </span><span class="kv-val">${na.siblings.map(s => esc(s.title)).join(', ')}</span></div>`;
          }
        }
        if (payload.memory?.items?.length) {
          ctxHtml += `<div class="kv"><span class="kv-key">向量记忆: </span><span class="kv-val">${payload.memory.items.length} 条 (最高 ${Math.round((payload.memory.items[0]?.similarity || 0) * 100)}%)</span></div>`;
        }
        ctxHtml += `<div class="kv"><span class="kv-key">质量分: </span><span class="kv-val">${payload.qualityScore || '?'}</span></div>`;
        if (payload.upstreamTexts?.length) {
          ctxHtml += `<div class="kv"><span class="kv-key">上游文本 (${payload.upstreamTexts.length}):</span></div>`;
          ctxHtml += `<pre>${payload.upstreamTexts.map(t => esc(typeof t === 'string' ? t.substring(0, 200) : JSON.stringify(t))).join('\n---\n')}</pre>`;
        }
        return ctxHtml || '<span style="color:#4a5568">无上下文数据</span>';

      case 'prompt':
        let promptHtml = '';
        if (payload.skipped) {
          // 图片路径：跳过了提示词构建
          promptHtml += `<div class="kv"><span class="kv-key" style="color:#fbbf24">⚡ 已跳过提示词构建</span></div>`;
          promptHtml += `<div class="kv"><span class="kv-key">原因: </span><span class="kv-val">${esc(payload.reason || '')}</span></div>`;
          if (payload.rawPrompt) {
            promptHtml += `<div class="kv"><span class="kv-key">原始提示词 (${payload.rawPromptLength || payload.rawPrompt.length} 字):</span> <span class="copy-btn" data-copy-prompt="${esc(payload.rawPrompt.substring(0, 5000))}">📋 复制</span></div>`;
            promptHtml += `<pre>${esc(payload.rawPrompt)}</pre>`;
          }
        } else {
          if (payload.parts) {
            const p = payload.parts;
            promptHtml += `<div class="kv"><span class="kv-key">场景: </span><span class="kv-val">${esc(p.scenario || '')}</span></div>`;
            if (p.nodeFeatures) promptHtml += `<div class="kv"><span class="kv-key">节点特征: </span><span class="kv-val">${esc(p.nodeFeatures)}</span></div>`;
          }
          if (payload.fullPrompt) {
            promptHtml += `<div class="kv"><span class="kv-key">完整 prompt (${payload.fullPromptLength || payload.fullPrompt.length} 字):</span> <span class="copy-btn" data-copy-prompt="${esc(payload.fullPrompt.substring(0, 5000))}">📋 复制</span></div>`;
            promptHtml += `<pre>${esc(payload.fullPrompt)}</pre>`;
          }
        }
        return promptHtml || '<span style="color:#4a5568">无提示词数据</span>';

      case 'path':
        return `
          <div class="kv"><span class="kv-key">判定结果: </span><span class="kv-val">${esc(payload.result || '')}</span></div>
          <div class="kv"><span class="kv-key">目标服务: </span><span class="kv-val">${esc(payload.targetService || '')}</span></div>
          ${payload.reason ? `<div class="kv"><span class="kv-key">判定依据:</span></div><pre>${esc(JSON.stringify(payload.reason, null, 2))}</pre>` : ''}
        `;

      case 'api_request':
        return `
          <div class="kv"><span class="kv-key">服务: </span><span class="kv-val">${esc(payload.service || '')}</span></div>
          <div class="kv"><span class="kv-key">动作: </span><span class="kv-val">${esc(payload.action || '')}</span></div>
          <div class="kv"><span class="kv-key">参数大小: </span><span class="kv-val">${payload.paramsSize || '?'} 字节</span></div>
          ${payload.params ? `<div class="kv"><span class="kv-key">参数:</span> <span class="copy-btn" data-copy-json='${esc(JSON.stringify(payload.params))}'>📋 复制</span></div><pre>${esc(JSON.stringify(payload.params, null, 2))}</pre>` : ''}
        `;

      case 'api_response':
        let respHtml = `
          <div class="kv"><span class="kv-key">服务: </span><span class="kv-val">${esc(payload.service || '')}</span></div>
          <div class="kv"><span class="kv-key">状态码: </span><span class="kv-val">${payload.statusCode || '?'}</span></div>
          <div class="kv"><span class="kv-key">耗时: </span><span class="kv-val">${payload.duration ? payload.duration + 'ms' : '?'}</span></div>
        `;
        if (payload.result) {
          respHtml += `<div class="kv"><span class="kv-key">结果类型: </span><span class="kv-val">${esc(payload.result.type || '')}</span></div>`;
          if (payload.result.imageCount) {
            respHtml += `<div class="kv"><span class="kv-key">图片数: </span><span class="kv-val">${payload.result.imageCount}</span></div>`;
          }
          if (payload.result.imageUrls?.length) {
            respHtml += payload.result.imageUrls.map(url =>
              `<div class="kv" style="margin-top:4px"><img src="${esc(url)}" style="max-width:120px;max-height:80px;border-radius:4px;border:1px solid #2a2d3a" /></div>`
            ).join('');
          }
        }
        if (payload.tokenUsage) {
          respHtml += `<div class="kv"><span class="kv-key">Token 用量: </span><span class="kv-val">${JSON.stringify(payload.tokenUsage)}</span></div>`;
        }
        return respHtml;

      case 'poll_progress':
        if (!Array.isArray(payload) || payload.length === 0) return '<span style="color:#4a5568">无轮询数据</span>';
        const last = payload[payload.length - 1];
        const pct = Math.round((last.pollIndex / last.maxPolls) * 100);
        return `
          <div class="kv"><span class="kv-key">任务ID: </span><span class="kv-val">${esc(last.taskId || '')}</span></div>
          <div class="kv"><span class="kv-key">进度: </span><span class="kv-val">${last.pollIndex}/${last.maxPolls} (${pct}%)</span></div>
          <div class="kv"><span class="kv-key">状态: </span><span class="kv-val">${esc(last.status || '')}</span></div>
          <div class="kv"><span class="kv-key">已耗时: </span><span class="kv-val">${last.elapsedMs ? (last.elapsedMs / 1000).toFixed(1) + 's' : '?'}</span></div>
          <div class="poll-bar-wrap"><div class="poll-bar" style="width:${pct}%"></div></div>
        `;

      case 'cdn_transfer':
        if (payload.event === 'start') {
          return `<div class="kv"><span class="kv-key">状态: </span><span class="kv-val">⏳ ${payload.imageCount} 张图片转存中...</span></div>`;
        }
        if (payload.event === 'done') {
          let cdnHtml = `
            <div class="kv"><span class="kv-key">状态: </span><span class="kv-val" style="color:#34d399">✅ 转存完成</span></div>
            <div class="kv"><span class="kv-key">数量: </span><span class="kv-val">${payload.imageCount} 张</span></div>
            <div class="kv"><span class="kv-key">耗时: </span><span class="kv-val">${payload.duration ? (payload.duration / 1000).toFixed(1) + 's' : '?'}</span></div>`;
          if (payload.cdnUrls?.length) {
            cdnHtml += payload.cdnUrls.map(url =>
              `<div class="kv"><span class="kv-key">CDN: </span><span class="kv-val" style="word-break:break-all">${esc(url)}</span></div>`
            ).join('');
          }
          return cdnHtml;
        }
        if (payload.event === 'error') {
          return `<div class="kv"><span class="kv-key">状态: </span><span class="kv-val" style="color:#f87171">❌ ${esc(payload.message || '转存失败')}</span></div>`;
        }
        return `<pre>${esc(JSON.stringify(payload, null, 2))}</pre>`;

      case 'stream':
        return `
          <div class="kv"><span class="kv-key">事件: </span><span class="kv-val">${esc(payload.event || '')}</span></div>
          ${payload.totalLength ? `<div class="kv"><span class="kv-key">总长度: </span><span class="kv-val">${payload.totalLength} 字</span></div>` : ''}
          ${payload.content ? `<pre>${esc(payload.content.substring(0, 500))}</pre>` : ''}
        `;

      case 'error':
        return `
          <div class="kv"><span class="kv-key">阶段: </span><span class="kv-val">${esc(payload.stage || '')}</span></div>
          <div class="kv"><span class="kv-key">类型: </span><span class="kv-val">${esc(payload.errorType || '')}</span></div>
          <div class="kv"><span class="kv-key">消息: </span><span class="kv-val" style="color:#f87171">${esc(payload.message || '')}</span></div>
          ${payload.statusCode ? `<div class="kv"><span class="kv-key">状态码: </span><span class="kv-val">${payload.statusCode}</span></div>` : ''}
        `;

      case 'complete':
        return `
          <div class="kv"><span class="kv-key">总耗时: </span><span class="kv-val">${payload.totalDuration ? (payload.totalDuration / 1000).toFixed(1) + 's' : '?'}</span></div>
          <div class="kv"><span class="kv-key">结果类型: </span><span class="kv-val">${esc(payload.resultType || '')}</span></div>
          <div class="kv"><span class="kv-key">结果摘要: </span><span class="kv-val">${esc(payload.resultSummary || '')}</span></div>
          ${payload.tokensUsed ? `<div class="kv"><span class="kv-key">Token: </span><span class="kv-val">${payload.tokensUsed}</span></div>` : ''}
        `;

      // 工作流专属 phase
      case 'workflow_input': {
        const inputs = payload.inputs || {};
        const inputEntries = Object.entries(inputs);
        let html = `<div class="kv"><span class="kv-key">工作流: </span><span class="kv-val">${esc(payload.workflowName || '')}</span></div>`;
        html += `<div class="kv"><span class="kv-key">模式: </span><span class="kv-val">${esc(payload.mode || 'blocking')}</span></div>`;
        if (payload.imageFiles) html += `<div class="kv"><span class="kv-key">图片文件: </span><span class="kv-val">${payload.imageFiles} 张</span></div>`;
        if (payload.upstreamImages) html += `<div class="kv"><span class="kv-key">上游图片: </span><span class="kv-val" style="word-break:break-all">${esc(payload.upstreamImages)}</span></div>`;
        if (inputEntries.length > 0) {
          html += `<div class="kv"><span class="kv-key">输入参数 (${inputEntries.length}):</span></div>`;
          html += `<pre>${esc(JSON.stringify(inputs, null, 2))}</pre>`;
        }
        return html;
      }

      case 'workflow_node': {
        const eventIcon = payload.event === 'finished' ? '✅' : payload.event === 'start' ? '⏳' : '▶';
        return `
          <div class="kv"><span class="kv-key">节点ID: </span><span class="kv-val">${esc(payload.nodeId || '')}</span></div>
          <div class="kv"><span class="kv-key">节点名称: </span><span class="kv-val">${esc(payload.nodeTitle || '')}</span></div>
          <div class="kv"><span class="kv-key">状态: </span><span class="kv-val">${eventIcon} ${esc(payload.status || payload.event || '')}</span></div>
        `;
      }

      case 'workflow_card': {
        if (payload.event === 'ready') {
          let html = `
            <div class="kv"><span class="kv-key">方向: </span><span class="kv-val">${esc(payload.directionName || '')} (第 ${payload.directionIndex} 个)</span></div>
            <div class="kv"><span class="kv-key">卡片数: </span><span class="kv-val">${payload.cardsCount} 张</span></div>
          `;
          if (payload.cardTitles?.length) {
            html += `<div class="kv"><span class="kv-key">卡片标题:</span></div>`;
            html += payload.cardTitles.map(t => `<div class="kv" style="padding-left:8px">· ${esc(t)}</div>`).join('');
          }
          return html;
        }
        if (payload.event === 'batch_ready') {
          return `
            <div class="kv"><span class="kv-key">工作流: </span><span class="kv-val">${esc(payload.workflowName || '')}</span></div>
            <div class="kv"><span class="kv-key">总卡片数: </span><span class="kv-val">${payload.cardsCount} 张</span></div>
          `;
        }
        return `<pre>${esc(JSON.stringify(payload, null, 2))}</pre>`;
      }

      default:
        return `<pre>${esc(JSON.stringify(payload, null, 2))}</pre>`;
    }
  }

  // 旧版扁平日志渲染
  function renderFlatLog(log) {
    const time = new Date(log.timestamp || Date.now()).toLocaleTimeString('zh-CN', { hour12: false });
    return `
      <div class="flat-log-item">
        <div class="flat-log-meta">
          <span class="flat-log-time">${time}</span>
          <span class="flat-log-step ${log.level || 'info'}">${esc(log.step || '处理中')}</span>
        </div>
        <div class="flat-log-content">${esc(log.content || '')}</div>
      </div>
    `;
  }


  // ===== 事件绑定 =====
  function bindEvents(container) {
    // 记录折叠/展开
    container.querySelectorAll('[data-toggle-record]').forEach(el => {
      el.addEventListener('click', () => {
        const id = el.getAttribute('data-toggle-record');
        if (state.expandedRecords.has(id)) {
          state.expandedRecords.delete(id);
        } else {
          state.expandedRecords.add(id);
        }
        renderAll();
      });
    });

    // 阶段折叠/展开
    container.querySelectorAll('[data-toggle-phase]').forEach(el => {
      el.addEventListener('click', () => {
        const key = el.getAttribute('data-toggle-phase');
        if (state.expandedPhases.has(key)) {
          state.expandedPhases.delete(key);
        } else {
          state.expandedPhases.add(key);
        }
        renderAll();
      });
    });

    // 复制 prompt 按钮
    container.querySelectorAll('[data-copy-prompt]').forEach(el => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        copyText(el.getAttribute('data-copy-prompt'));
        el.textContent = '✅ 已复制';
        setTimeout(() => { el.textContent = '📋 复制'; }, 1500);
      });
    });

    // 复制 JSON 按钮
    container.querySelectorAll('[data-copy-json]').forEach(el => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        copyText(el.getAttribute('data-copy-json'));
        el.textContent = '✅ 已复制';
        setTimeout(() => { el.textContent = '📋 复制'; }, 1500);
      });
    });
  }

  // ===== 增量更新（避免每次全量渲染） =====
  // 对于 poll_progress 等高频更新，只更新对应 DOM 节点
  function updatePollProgress(execId, payload) {
    const key = `${execId}:poll_progress`;
    const detailEl = document.querySelector(`[data-phase-detail="${CSS.escape(key)}"]`);
    if (detailEl && state.expandedPhases.has(key)) {
      const rec = state.records.find(r => r.executionId === execId);
      if (rec && rec.phases.poll_progress) {
        detailEl.innerHTML = renderPhaseDetail('poll_progress', rec.phases.poll_progress);
      }
    }
    // 更新摘要行
    const phaseRow = document.querySelector(`[data-toggle-phase="${CSS.escape(key)}"]`);
    if (phaseRow) {
      const summaryEl = phaseRow.querySelector('.phase-summary');
      if (summaryEl && Array.isArray(payload)) {
        const last = payload[payload.length - 1];
        summaryEl.textContent = `${last.pollIndex}/${last.maxPolls} → ${last.status}`;
      }
    }
  }

  // ===== 消息处理 =====

  // 处理新版结构化 debug 消息
  function handleDebugMessage(data) {
    if (!data || !data.executionId || !data.phase) return;

    const { executionId, phase, payload } = data;

    // 查找或创建记录
    let rec = state.records.find(r => r.executionId === executionId);
    if (!rec) {
      rec = new ExecutionRecord(executionId);
      state.records.push(rec);
      // 限制最大记录数
      if (state.records.length > MAX_RECORDS) {
        state.records.shift();
      }
      // 自动展开最新记录
      state.expandedRecords.add(executionId);
    }

    rec.addPhase(phase, payload);

    // 未打开面板时闪烁提示
    if (!state.isOpen) {
      toggle.classList.add('has-new');
    }

    // 高频阶段（poll_progress）增量更新，其他全量渲染
    if (phase === 'poll_progress') {
      // 如果记录还没渲染过，先全量渲染
      const recordEl = document.querySelector(`[data-exec-id="${CSS.escape(executionId)}"]`);
      if (!recordEl) {
        renderAll();
      } else {
        updatePollProgress(executionId, rec.phases.poll_progress);
      }
    } else {
      renderAll();
    }

    // 自动滚动到顶部（最新记录在最上面）
    const body = document.getElementById('ai-debug-body');
    if (body) body.scrollTop = 0;
  }

  // 处理旧版扁平日志（兼容 ai_log）
  let streamingItem = null;
  let streamingContent = '';

  function handleFlatLog(data) {
    if (!data) return;

    const level = data.level || 'info';
    const step = data.step || '处理中';
    const content = data.content || '';
    const timestamp = data.timestamp || Date.now();

    // 流式输出特殊处理
    if (level === 'stream_start' || level === 'stream_token' || level === 'stream_end') {
      handleStreamLog(level, content, timestamp);
      return;
    }

    state.flatLogs.push({ level, step, content, timestamp });
    // 限制扁平日志数量
    if (state.flatLogs.length > 100) {
      state.flatLogs.shift();
    }

    if (!state.isOpen) {
      toggle.classList.add('has-new');
    }

    renderAll();
  }

  function handleStreamLog(level, content, timestamp) {
    const body = document.getElementById('ai-debug-body');
    if (!body) return;

    if (level === 'stream_start') {
      streamingContent = '';
      const time = new Date(timestamp).toLocaleTimeString('zh-CN', { hour12: false });
      streamingItem = document.createElement('div');
      streamingItem.className = 'flat-log-item';
      streamingItem.innerHTML = `
        <div class="flat-log-meta">
          <span class="flat-log-time">${time}</span>
          <span class="flat-log-step info">AI 生成中</span>
          <span class="ai-stream-cursor">▋</span>
        </div>
        <div class="flat-log-content ai-stream-content"></div>
      `;
      body.appendChild(streamingItem);
      body.scrollTop = body.scrollHeight;
      if (!state.isOpen) toggle.classList.add('has-new');
      return;
    }

    if (level === 'stream_token') {
      if (!streamingItem) {
        // 补创建
        handleStreamLog('stream_start', '', timestamp);
      }
      streamingContent += content;
      const contentEl = streamingItem.querySelector('.ai-stream-content');
      if (contentEl) contentEl.textContent = streamingContent;
      body.scrollTop = body.scrollHeight;
      return;
    }

    if (level === 'stream_end' && streamingItem) {
      const cursor = streamingItem.querySelector('.ai-stream-cursor');
      if (cursor) cursor.remove();
      const stepEl = streamingItem.querySelector('.flat-log-step');
      if (stepEl) {
        stepEl.className = 'flat-log-step success';
        stepEl.textContent = `AI 完成 · ${streamingContent.length} 字`;
      }
      streamingItem = null;
      streamingContent = '';
    }
  }

  // ===== WebSocket 监听 =====
  function attachWsListener() {
    const websocket = ServiceLocator.has('websocket') ? ServiceLocator.get('websocket') : null;
    if (!websocket) {
      setTimeout(attachWsListener, 500);
      return;
    }

    websocket.on('ai_debug_log', handleDebugMessage);
    websocket.on('ai_log', handleFlatLog);

    websocket.on('image_urls_updated', (data) => {
      if (!data || !data.cdnUrls || !data.sourceCardId) return;
      const app = ServiceLocator?.has('board') ? ServiceLocator.get('board') : null;
      if (!app || !app.cards) return;

      const targetCards = app.cards.filter(c => c.sourceCardId === data.sourceCardId && c.image);

      if (targetCards.length === 0) {
        const tempCards = app.cards.filter(c =>
          c.image && typeof c.image === 'string' &&
          !c.image.startsWith('blob:') && !c.image.startsWith('data:') &&
          !c.image.startsWith('https://cdn.')
        );
        data.cdnUrls.forEach((cdnUrl, i) => {
          const card = tempCards[i];
          if (!card) return;
          card.image = cdnUrl;
          const imgEl = document.querySelector(`[data-id="${card.id}"] .card-image`);
          if (imgEl) imgEl.src = cdnUrl;
        });
      } else {
        data.cdnUrls.forEach((cdnUrl, i) => {
          const card = targetCards[i];
          if (!card) return;
          card.image = cdnUrl;
          const imgEl = document.querySelector(`[data-id="${card.id}"] .card-image`);
          if (imgEl) imgEl.src = cdnUrl;
        });
      }

      if (app.saveToStorage) app.saveToStorage(true);
      const apiClient = ServiceLocator.has('apiClient') ? ServiceLocator.get('apiClient') : null;
      if (apiClient && typeof apiClient.immediateSave === 'function') {
        apiClient.immediateSave(false).catch(() => {});
      }
    });
  }
  attachWsListener();

  // ===== 可见性检查 =====
  // 本地开发环境对所有账户开放，生产环境仅管理员或 debug=1
  function checkVisibility() {
    const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (isLocal || window.location.search.includes('debug=1')) {
      toggle.style.display = 'flex';
      ServiceLocator.register('isAdmin', true);
      return;
    }
    const auth = ServiceLocator.has('auth') ? ServiceLocator.get('auth') : null;
    const user = auth?.currentUser || null;
    if (!user) { setTimeout(checkVisibility, 800); return; }
    const isAdmin = isAdminUser(user);
    toggle.style.display = isAdmin ? 'flex' : 'none';
    if (isAdmin) ServiceLocator.register('isAdmin', true);
  }
  checkVisibility();

})();
