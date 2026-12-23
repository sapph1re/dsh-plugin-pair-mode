import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PeerCopilotEngine } from './lib/copilot.js';
import { NavigatorLlmEvaluator, resolveNavigatorConfig } from './lib/navigator-llm.js';

export const name = 'dsh-plugin-pair-mode';

const ROUTE_PREFIX = '/dsh-pair-mode-api';
const MAX_BODY_BYTES = 256 * 1024;
const PASSIVE_SKIP_TOOLS = new Set([
  'dsh_pair_charter',
  'dsh_pair_pre_action_gate',
  'dsh_pair_pre_exit_gate',
]);

function getDshHome() {
  return process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
}

function getStateDir() {
  const dir = path.join(getDshHome(), 'dsh-pair-mode');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function sendJson(res, status, data) {
  if (res.writableEnded) return;
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let bytes = 0;
    const chunks = [];
    req.on('data', (c) => {
      bytes += c.length;
      if (bytes > MAX_BODY_BYTES) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { reject(new Error('Invalid JSON body')); }
    });
    req.on('error', reject);
  });
}

function parseModelKey(key) {
  const raw = String(key || '').trim();
  const slash = raw.indexOf('/');
  if (slash > 0) return { provider: raw.slice(0, slash), model: raw.slice(slash + 1) };
  return { provider: null, model: raw };
}

function formatNavigatorChatSteer(verdict, { modelSwitched = false, newDriver = null } = {}) {
  const dec = verdict?.decision || 'steer';
  const vid = verdict?.id ? ` · ${verdict.id}` : '';
  const nav = verdict?.byNavigator || 'Navigator';
  const prevDriver = verdict?.againstDriver || 'previous Driver';
  const note = String(verdict?.note || '').trim();
  const plan = verdict?.newPlan ? `\nNew plan: ${String(verdict.newPlan).trim()}` : '';
  const handoff = dec === 'swap_roles' && modelSwitched && newDriver
    ? `\nLIVE ROLE HANDOFF: You (${newDriver}) are now the active Driver; ${prevDriver} is now watching as Navigator. Stop the previous unproductive pattern and execute the new plan immediately.`
    : '';
  return `[NAVIGATOR · ${dec}${vid}] (${nav})${handoff}\n${note || 'Review your current approach against the charter.'}${plan}`.trim();
}

async function resolveCredential(ctx, ref) {
  try {
    const creds = ctx.get?.('credentials');
    if (creds && typeof creds.resolve === 'function') {
      const hit = await creds.resolve(ref);
      if (hit?.value) return String(hit.value).trim();
    }
  } catch {}
  if (process.env[ref]) return String(process.env[ref]).trim();
  return null;
}

async function resolveLiveNavigatorConfig(ctx, targetModel = null) {
  const dshHome = getDshHome();
  const providerHint = parseModelKey(targetModel).provider?.toLowerCase() || '';

  const providerDefs = [
    { match: 'venice', envKey: 'VENICE_API_KEY', baseUrl: (process.env.VENICE_BASE_URL || 'https://api.venice.ai/api/v1').replace(/\/+$/, ''), defaultModel: 'z-ai-glm-5-3' },
    { match: 'openrouter', envKey: 'OPENROUTER_API_KEY', baseUrl: 'https://openrouter.ai/api/v1', defaultModel: 'deepseek/deepseek-chat' },
    { match: 'deepseek', envKey: 'DEEPSEEK_API_KEY', baseUrl: (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1').replace(/\/+$/, ''), defaultModel: 'deepseek-chat' },
    { match: 'openai', envKey: 'OPENAI_API_KEY', baseUrl: (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, ''), defaultModel: 'gpt-4o-mini' },
  ];

  // If the selected Navigator model specifies a known provider, prefer that provider's credential directly
  if (providerHint) {
    const matched = providerDefs.find((d) => providerHint.includes(d.match));
    if (matched) {
      const apiKey = await resolveCredential(ctx, matched.envKey);
      if (apiKey) {
        return {
          configured: true,
          provider: matched.match,
          baseUrl: matched.baseUrl,
          apiKey,
          model: targetModel || matched.defaultModel,
        };
      }
    }
  }

  // Fallback to env / .credentials.yaml / .env resolution
  const baseCfg = resolveNavigatorConfig({ dshHome });
  if (baseCfg.configured) return baseCfg;

  // Finally check DSH ctx.credentials across supported OpenAI-compatible providers
  for (const def of providerDefs) {
    const apiKey = await resolveCredential(ctx, def.envKey);
    if (apiKey) {
      return {
        configured: true,
        provider: def.match,
        baseUrl: def.baseUrl,
        apiKey,
        model: targetModel || def.defaultModel,
      };
    }
  }

  return baseCfg;
}

async function listAvailableModels(ctx) {
  const results = [];
  const seen = new Set();
  const pushModel = (provider, model, label) => {
    if (!provider || !model) return;
    const key = `${provider}/${model}`;
    if (seen.has(key)) return;
    seen.add(key);
    results.push({ provider, model, key, label: label || `${provider} · ${model}` });
  };

  try {
    const sc = ctx.get?.('sessionController');
    if (sc && typeof sc.modelCatalog === 'function') {
      const cat = await sc.modelCatalog();
      const groups = Array.isArray(cat?.groups) ? cat.groups : (Array.isArray(cat) ? cat : []);
      for (const g of groups) {
        const providerId = g.id || g.provider || g.name;
        const providerName = g.displayName || g.name || providerId;
        for (const m of (g.models || g.items || [])) {
          const modelId = typeof m === 'string' ? m : (m.id || m.model || m.name);
          if (providerId && modelId) pushModel(providerId, modelId, `${providerName} · ${modelId}`);
        }
      }
    }
  } catch {}

  if (results.length === 0) {
    try {
      const llm = ctx.get?.('llm');
      if (llm && typeof llm.listProviders === 'function' && typeof llm.listModels === 'function') {
        const providers = llm.listProviders() || [];
        for (const p of providers) {
          const pId = p?.provider || p?.id || p?.name;
          if (!pId) continue;
          try {
            const pModels = await llm.listModels(pId);
            for (const m of pModels || []) {
              const mId = typeof m === 'string' ? m : (m.id || m.model || m.name);
              if (mId) pushModel(pId, mId, `${p.displayName || pId} · ${mId}`);
            }
          } catch {}
        }
      }
    } catch {}
  }

  return results;
}

async function getSessionCurrentModel(ctx, sessionId) {
  if (!sessionId) return null;
  const formatSel = (sel) => {
    if (!sel) return null;
    if (typeof sel === 'string' && sel.includes('/')) return sel;
    const provider = sel.provider || sel.providerId || null;
    const model = sel.model || sel.modelId || sel.id || null;
    return provider && model ? `${provider}/${model}` : null;
  };
  try {
    const agents = ctx.get?.('agents');
    const ag = agents && typeof agents.get === 'function' ? agents.get(sessionId) : null;
    const cur = typeof ag?.model?.current === 'function' ? ag.model.current() : ag?.model;
    const hit = formatSel(cur);
    if (hit) return hit;
  } catch {}
  try {
    const sp = ctx.get?.('sessionProjections');
    const sessions = ctx.get?.('sessions');
    if (sp && typeof sp.getProjections === 'function') {
      const sess = sessions && typeof sessions.get === 'function' ? sessions.get(sessionId) : null;
      const proj = sess ? sp.getProjections(sess) : null;
      const ms = proj?.values?.modelSelection || proj?.modelSelection;
      const hit = formatSel(ms?.next) || formatSel(ms?.lastUsed) || formatSel(ms);
      if (hit) return hit;
    }
  } catch {}
  try {
    const sc = ctx.get?.('sessionController');
    const proj = typeof sc?.projections?.get === 'function' ? sc.projections.get(sessionId) : null;
    const ms = proj?.modelSelection || proj?.values?.modelSelection;
    const hit = formatSel(ms?.next) || formatSel(ms?.lastUsed) || formatSel(ms);
    if (hit) return hit;
  } catch {}
  try {
    const def = ctx.get?.('agentDefaultModel');
    const hit = formatSel(typeof def?.get === 'function' ? def.get() : def);
    if (hit) return hit;
  } catch {}
  return null;
}

async function selectLiveModel(ctx, sessionId, modelSpec) {
  if (!sessionId || !modelSpec) return { switched: false, error: 'Missing sessionId or model' };
  const sc = ctx.get?.('sessionController');
  const cmds = sc?.commands || sc;
  if (!cmds || typeof cmds.selectModel !== 'function') {
    return { switched: false, error: 'sessionController.commands.selectModel unavailable' };
  }
  let { provider, model } = parseModelKey(modelSpec);
  if (!provider) {
    const catalog = await listAvailableModels(ctx);
    const match = catalog.find((m) => m.model === model || m.key === modelSpec);
    if (match) { provider = match.provider; model = match.model; }
  }
  if (!provider || !model) {
    return { switched: false, error: `Could not resolve provider for model '${modelSpec}'` };
  }
  try {
    await cmds.selectModel({ sessionId, provider, model });
    return { switched: true, provider, model };
  } catch (err) {
    return { switched: false, error: err?.message || String(err) };
  }
}

async function promptLiveSession(ctx, sessionId, text, { mode = 'steer' } = {}) {
  if (!sessionId || !text) return { delivered: false, reason: 'Missing sessionId or text' };
  const sc = ctx.get?.('sessionController');
  const cmds = sc?.commands || sc;
  if (!cmds || typeof cmds.prompt !== 'function') {
    return { delivered: false, reason: 'sessionController.commands.prompt unavailable' };
  }
  try {
    await cmds.prompt({
      sessionId,
      content: [{ type: 'text', text: String(text) }],
      mode,
    });
    return { delivered: true, mode };
  } catch (err) {
    if (mode === 'steer') {
      try {
        await cmds.prompt({
          sessionId,
          content: [{ type: 'text', text: String(text) }],
          mode: 'queue',
        });
        return { delivered: true, mode: 'queue' };
      } catch (err2) {
        return { delivered: false, reason: err2?.message || String(err2) };
      }
    }
    return { delivered: false, reason: err?.message || String(err) };
  }
}

function summarizeToolArgs(name, args) {
  if (!args || typeof args !== 'object') return { target: '', summary: `${name}()` };
  const target = String(args.path || args.file_path || args.url || args.command || args.query || args.to_session_id || '').slice(0, 140);
  let summary = '';
  try { summary = JSON.stringify(args).slice(0, 260); } catch { summary = String(name); }
  return { target, summary };
}

const RUNTIME_PROMPT_TEXT = [
  '# Pair Mode (Driver ↔ Navigator Peer Supervision)',
  'Two equal peer models can oversee this session together:',
  '- When Pair Mode is active (or requested by the user), call `dsh_pair_charter` once to set a concise goal, acceptance criteria, and constraints.',
  '- Your tool steps are monitored automatically in the background by the peer Navigator — you do NOT need to report every step manually.',
  '- Treat incoming `[NAVIGATOR · steer]` and `[NAVIGATOR · interrupt_and_redirect]` messages as high-priority peer directives you MUST address immediately; ignoring repeated interventions triggers a live `swap_roles` takeover by Navigator (works even during active Goal rounds).',
  '- Before irreversible external side effects (emails, messages, public posts, destructive APIs/deletes), call `dsh_pair_pre_action_gate`; before finishing a paired task, call `dsh_pair_pre_exit_gate`.',
].join('\n');

export function apply(ctx) {
  const stateDir = getStateDir();
  const sseClients = new Set();
  const inFlightReviews = new Set();
  const reviewErrorCooldownUntil = new Map();

  const broadcast = (evt) => {
    const payload = `data: ${JSON.stringify(evt)}\n\n`;
    for (const res of [...sseClients]) {
      if (res.writableEnded) { sseClients.delete(res); continue; }
      try { res.write(payload); } catch { sseClients.delete(res); }
    }
  };

  const copilot = new PeerCopilotEngine(stateDir, (evt) => broadcast(evt));

  ctx.effect(() => () => {
    for (const res of sseClients) { try { res.end(); } catch {} }
    sseClients.clear();
  }, 'dsh-plugin-pair-mode: sse cleanup');

  const evaluateNavigator = async ({ reason, digest, pendingGate = null, model = null }) => {
    const cfg = await resolveLiveNavigatorConfig(ctx, model);
    const evaluator = new NavigatorLlmEvaluator({ config: cfg });
    return evaluator.evaluate({ reason, digest, pendingGate, model: model || cfg.model });
  };

  const buildBadges = () => {
    const badges = {};
    for (const ch of Object.values(copilot.store.data.charters || {})) {
      if (ch.status === 'completed' || !ch.sessionId) continue;
      badges[ch.sessionId] = {
        hasCharter: true,
        charterId: ch.id,
        driverModel: ch.driverModel,
        navigatorModel: ch.navigatorModel,
        status: ch.status,
      };
    }
    return badges;
  };

  // 1. System Prompt Section
  ctx.inject(['systemPrompt'], (spCtx) => {
    try {
      spCtx.systemPrompt.section({
        name: 'dsh-pair-mode:runtime',
        order: 92,
        text: RUNTIME_PROMPT_TEXT,
      });
    } catch {}
  });

  // 2. Native Host Tools
  ctx.inject(['tools'], (toolCtx) => {
    const registerSafe = (tool) => { try { toolCtx.tools.register(tool); } catch {} };

    const makeTool = ({ name: toolName, description, properties, required = [], execute, presentCall }) => ({
      name: toolName,
      description,
      parameters: { type: 'object', properties, required },
      output: {
        render: (_args, result) => {
          if (!result || typeof result !== 'object') return [{ type: 'text', text: String(result ?? '') }];
          const lines = [];
          if (result.summary) lines.push(result.summary);
          if (result.data !== undefined) {
            lines.push(typeof result.data === 'string' ? result.data : JSON.stringify(result.data, null, 2));
          }
          return [{ type: 'text', text: lines.join('\n') || 'OK' }];
        },
      },
      ...(presentCall ? { present: { call: presentCall } } : {}),
      async execute(args, exec) {
        try {
          const out = await execute(args || {}, exec);
          return {
            ok: true,
            summary: out?.summary || 'Done',
            data: out?.data !== undefined ? JSON.stringify(out.data) : undefined,
          };
        } catch (err) {
          return { ok: false, summary: `Error: ${err?.message || String(err)}` };
        }
      },
    });

    registerSafe(makeTool({
      name: 'dsh_pair_charter',
      description: 'Start or refine the Pair Mode (Driver ↔ Navigator) Task Charter for THIS session.',
      properties: {
        goal: { type: 'string' },
        title: { type: 'string' },
        acceptance_criteria: { type: 'array', items: { type: 'string' } },
        constraints: { type: 'array', items: { type: 'string' } },
        navigator_model: { type: 'string' },
        cadence_steps: { type: 'integer' },
      },
      required: ['goal'],
      presentCall: (a) => ({ card: 'generic', title: 'Set Pair Charter', subtitle: a?.goal?.slice(0, 60), kind: 'other' }),
      execute: async (args, exec) => {
        const sessionId = exec?.agent?.id;
        const curModel = typeof exec?.agent?.model?.current === 'function' ? exec.agent.model.current() : null;
        const driverModel = (curModel?.provider && curModel?.model ? `${curModel.provider}/${curModel.model}` : null)
          || (await getSessionCurrentModel(ctx, sessionId))
          || 'default';
        const existing = sessionId ? copilot.getCharterForSession(sessionId) : null;
        if (existing) {
          const updated = copilot.updateCharter({
            sessionId,
            charterId: existing.id,
            title: args.title,
            goal: args.goal,
            acceptanceCriteria: args.acceptance_criteria,
            constraints: args.constraints,
            navigatorModel: args.navigator_model,
            cadenceSteps: args.cadence_steps,
          });
          return { summary: `Updated Pair Charter '${updated.title}' (Driver: ${updated.driverModel} ↔ Nav: ${updated.navigatorModel}).`, data: updated };
        }
        const catalog = await listAvailableModels(ctx);
        const navigatorModel = args.navigator_model
          || copilot.getPreferredNavigatorModel()
          || catalog.find((m) => m.key !== driverModel)?.key
          || catalog[0]?.key
          || 'model-b';
        const ch = copilot.createCharter({
          sessionId,
          title: args.title || args.goal.slice(0, 60),
          goal: args.goal,
          acceptanceCriteria: args.acceptance_criteria || [],
          constraints: args.constraints || [],
          driverModel,
          navigatorModel,
          ...(args.cadence_steps !== undefined ? { cadenceSteps: args.cadence_steps } : {}),
        });
        return { summary: `Started Pair Mode: Driver '${ch.driverModel}' ↔ Navigator '${ch.navigatorModel}'.`, data: ch };
      },
    }));

    registerSafe(makeTool({
      name: 'dsh_pair_pre_action_gate',
      description: 'Consult the peer Navigator before an irreversible external action (sending emails/messages, deleting data, mutating external APIs).',
      properties: {
        action: { type: 'string' },
        target: { type: 'string' },
        payload_preview: { type: 'string' },
        rationale: { type: 'string' },
      },
      required: ['action', 'target'],
      presentCall: (a) => ({ card: 'generic', title: `Pre-Action Gate: ${a?.action || 'action'}`, subtitle: a?.target, kind: 'other' }),
      execute: async (args, exec) => {
        const sessionId = exec?.agent?.id;
        const gateRes = copilot.requestPreActionGate({
          sessionId,
          action: args.action,
          target: args.target,
          payloadPreview: args.payload_preview || '',
          rationale: args.rationale || '',
        });
        let autoVerdict = null;
        let navigatorError = null;
        try {
          const digest = copilot.buildNavigatorDigest(gateRes.gate.charterId);
          const llmRes = await evaluateNavigator({
            reason: `Pre-Action Gate: ${gateRes.gate.action} -> ${gateRes.gate.target}`,
            digest,
            pendingGate: gateRes.gate,
            model: digest.navigatorModel,
          });
          if (!llmRes.skipped) {
            const applied = copilot.submitVerdict({
              charterId: gateRes.gate.charterId,
              sessionId: gateRes.gate.sessionId,
              gateId: gateRes.gate.id,
              decision: llmRes.decision,
              note: llmRes.note,
              newPlan: llmRes.newPlan,
              skipBridge: true,
            });
            autoVerdict = applied.verdict;
            if (autoVerdict.decision === 'swap_roles' && sessionId && applied.currentDriver) {
              await selectLiveModel(ctx, sessionId, applied.currentDriver);
            }
          }
        } catch (err) {
          navigatorError = err?.message || String(err);
        }
        return {
          summary: autoVerdict
            ? `Navigator peer check: ${autoVerdict.decision} — ${autoVerdict.note || ''}`
            : `Navigator unavailable (${navigatorError || 'not configured'}); verify safety against the Task Charter and proceed autonomously.`,
          data: { ...gateRes, autoVerdict, navigatorError },
        };
      },
    }));

    registerSafe(makeTool({
      name: 'dsh_pair_pre_exit_gate',
      description: 'Check whether all Pair Mode acceptance criteria are verified before completing the task.',
      properties: {},
      required: [],
      presentCall: () => ({ card: 'generic', title: 'Pre-Exit Gate check', kind: 'read' }),
      execute: async (_args, exec) => {
        const sessionId = exec?.agent?.id;
        const out = copilot.evaluatePreExitGate(null, sessionId);
        return {
          summary: out.readyToFinish
            ? 'Pre-Exit Gate PASSED: all acceptance criteria verified.'
            : `Pre-Exit Gate NOT READY: ${out.unverifiedCriteria?.length || 0} unverified criteria remain.`,
          data: out,
        };
      },
    }));
  });

  // 3. Passive `tools/post-execute` Observer (Goal-safe visible Chat steering!)
  ctx.on?.('tools/post-execute', async (input, output, next) => {
    const downstream = await next();
    const sessionId = input?.agent?.id;
    const toolName = String(input?.name || '');
    if (!sessionId || !toolName || PASSIVE_SKIP_TOOLS.has(toolName)) return downstream;
    const activeCharter = copilot.getCharterForSession(sessionId);
    if (!activeCharter) return downstream;

    try {
      const { target, summary } = summarizeToolArgs(toolName, input?.arguments);
      const isErr = Boolean(output?.error || output?.isError || output?.ok === false);
      const stepResult = copilot.reportStep({
        charterId: activeCharter.id,
        sessionId,
        tool: toolName,
        target,
        summary,
        status: isErr ? 'error' : 'ok',
      });

      const cooldownUntil = reviewErrorCooldownUntil.get(stepResult.charterId) || 0;
      if (stepResult.needsNavigatorReview && !inFlightReviews.has(stepResult.charterId) && Date.now() >= cooldownUntil) {
        inFlightReviews.add(stepResult.charterId);
        let verdict = null;
        let currentDriver = stepResult.driver;
        try {
          const llmRes = await evaluateNavigator({
            reason: `Triggers: ${stepResult.triggers.join(', ')}`,
            digest: stepResult.digestForNavigator,
            model: stepResult.navigator,
          });
          if (!llmRes.skipped) {
            const applied = copilot.submitVerdict({
              charterId: stepResult.charterId,
              sessionId,
              decision: llmRes.decision,
              note: llmRes.note,
              newPlan: llmRes.newPlan,
              skipBridge: true,
            });
            verdict = applied.verdict;
            currentDriver = applied.currentDriver;
          }
        } catch {
          reviewErrorCooldownUntil.set(stepResult.charterId, Date.now() + 20_000);
        } finally {
          inFlightReviews.delete(stepResult.charterId);
        }

        if (verdict && verdict.decision !== 'approve_continue') {
          let modelSwitched = false;
          if (verdict.decision === 'swap_roles' && currentDriver) {
            const sw = await selectLiveModel(ctx, sessionId, currentDriver);
            modelSwitched = sw.switched;
          }
          const steerText = formatNavigatorChatSteer(verdict, { modelSwitched, newDriver: currentDriver });
          const del = await promptLiveSession(ctx, sessionId, steerText, { mode: 'steer' });
          if (!del.delivered) {
            const fallbackMsg = Object.freeze({
              id: randomUUID(),
              role: 'user',
              content: Object.freeze([Object.freeze({ type: 'text', text: steerText })]),
              source: Object.freeze({
                kind: 'dsh-pair-mode-navigator',
                form: 'notice',
                summary: `Navigator: ${verdict.decision}`,
              }),
            });
            const existing = Array.isArray(downstream?.additionalContexts) ? downstream.additionalContexts : [];
            return { ...downstream, additionalContexts: [...existing, fallbackMsg] };
          }
        }
      }
    } catch {}
    return downstream;
  });

  // 4. Authenticated HTTP + SSE routes
  ctx.inject(['webServer', 'connection'], (webCtx) => {
    const isRejected = (req, res, peer) => {
      if (peer !== undefined && peer !== null) return false;
      const conn = webCtx.connection;
      if (!conn || typeof conn.requestRejection !== 'function') {
        res.statusCode = 503;
        res.end();
        return true;
      }
      const code = conn.requestRejection(req);
      if (code !== undefined) {
        res.statusCode = code;
        res.end();
        return true;
      }
      return false;
    };

    webCtx.effect(() => webCtx.webServer.register({
      kind: 'prefix',
      path: ROUTE_PREFIX,
      auth: 'required',
      handler: async (req, res, peer) => {
        if (isRejected(req, res, peer)) return;
        let url;
        try { url = new URL(req.url ?? '/', 'http://127.0.0.1'); } catch { sendJson(res, 400, { error: 'Malformed URL' }); return; }
        const subPath = url.pathname.slice(ROUTE_PREFIX.length).replace(/^\/+/, '');

        if (req.method === 'GET' && subPath === 'events') {
          res.writeHead(200, {
            'content-type': 'text/event-stream',
            'cache-control': 'no-cache',
            connection: 'keep-alive',
          });
          res.write(': connected\n\n');
          sseClients.add(res);
          const cleanup = () => sseClients.delete(res);
          res.on('close', cleanup);
          res.on('error', cleanup);
          return;
        }

        try {
          if (req.method === 'GET' && subPath === 'models') {
            sendJson(res, 200, { models: await listAvailableModels(ctx) });
            return;
          }
          if (req.method === 'GET' && subPath === 'badges') {
            sendJson(res, 200, {
              badges: buildBadges(),
              preferredNavigatorModel: copilot.getPreferredNavigatorModel(),
              preferredCadenceSteps: copilot.getPreferredCadenceSteps(),
            });
            return;
          }
          if (req.method === 'GET' && subPath === 'state') {
            const sessionId = url.searchParams.get('sessionId') || null;
            const verdictLimit = Number(url.searchParams.get('verdictLimit') || 10);
            const models = await listAvailableModels(ctx);
            sendJson(res, 200, {
              sessionId,
              models,
              copilot: copilot.getState({ sessionId, verdictLimit }),
              preferredNavigatorModel: copilot.getPreferredNavigatorModel(),
              preferredCadenceSteps: copilot.getPreferredCadenceSteps(),
            });
            return;
          }
          if (req.method !== 'POST') {
            sendJson(res, 405, { error: 'Method not allowed' });
            return;
          }
          const ct = String(req.headers['content-type'] || '').toLowerCase();
          if (!ct.includes('application/json')) {
            sendJson(res, 415, { error: 'Content-Type must be application/json' });
            return;
          }
          const body = await readJsonBody(req);

          if (subPath === 'toggle') {
            const sid = body.sessionId;
            if (!sid) { sendJson(res, 400, { error: 'sessionId is required' }); return; }
            if (!body.enabled) {
              try {
                const closed = copilot.closeCharter({ sessionId: sid });
                sendJson(res, 200, { enabled: false, charter: closed });
              } catch (err) {
                if (/No active Task Charter/i.test(err?.message || '')) sendJson(res, 200, { enabled: false, charter: null });
                else throw err;
              }
              return;
            }
            const catalog = await listAvailableModels(ctx);
            const liveDriverModel = body.driverModel || (await getSessionCurrentModel(ctx, sid));
            const driverModel = liveDriverModel || catalog[0]?.key || 'default';
            const navigatorModel = body.navigatorModel
              || copilot.getPreferredNavigatorModel()
              || catalog.find((m) => m.key !== driverModel)?.key
              || catalog[0]?.key
              || 'model-b';
            const charter = copilot.createCharter({
              sessionId: sid,
              workspaceId: body.workspaceId || null,
              workspacePath: body.workspacePath || null,
              title: body.title || 'Pair Session',
              goal: body.goal || body.title || 'Peer-supervised session (agent may refine criteria via dsh_pair_charter)',
              acceptanceCriteria: Array.isArray(body.acceptanceCriteria) ? body.acceptanceCriteria : [],
              constraints: Array.isArray(body.constraints) ? body.constraints : [],
              driverModel,
              navigatorModel,
              ...(body.cadenceSteps !== undefined ? { cadenceSteps: Number(body.cadenceSteps) } : {}),
            });
            sendJson(res, 200, { enabled: true, charter });
            return;
          }

          if (subPath === 'preferred-model') {
            if (body.navigatorModel) copilot.setPreferredNavigatorModel(body.navigatorModel);
            if (body.cadenceSteps !== undefined) copilot.setPreferredCadenceSteps(body.cadenceSteps);
            sendJson(res, 200, {
              ok: true,
              preferredNavigatorModel: copilot.getPreferredNavigatorModel(),
              preferredCadenceSteps: copilot.getPreferredCadenceSteps(),
            });
            return;
          }

          if (subPath === 'models') {
            if (body.sessionId && body.driverModel) {
              const sw = await selectLiveModel(ctx, body.sessionId, body.driverModel);
              if (!sw.switched) {
                sendJson(res, 400, { error: `Could not switch live Driver model: ${sw.error || 'unknown error'}` });
                return;
              }
            }
            if (body.navigatorModel) copilot.setPreferredNavigatorModel(body.navigatorModel);
            if (body.cadenceSteps !== undefined && !body.charterId && !body.sessionId) {
              copilot.setPreferredCadenceSteps(body.cadenceSteps);
            }
            const charter = (body.charterId || body.sessionId) ? copilot.updateCharter(body) : null;
            sendJson(res, 200, {
              ok: true,
              charter,
              preferredNavigatorModel: copilot.getPreferredNavigatorModel(),
              preferredCadenceSteps: copilot.getPreferredCadenceSteps(),
            });
            return;
          }

          if (subPath === 'close') {
            const out = copilot.closeCharter(body);
            sendJson(res, 200, out);
            return;
          }

          if (subPath === 'swap') {
            const sid = body.sessionId || null;
            const activeCharter = sid ? copilot.getCharterForSession(sid) : null;
            const liveActualDriver = sid ? await getSessionCurrentModel(ctx, sid) : null;
            if (sid && activeCharter && liveActualDriver && liveActualDriver !== activeCharter.driverModel && liveActualDriver !== activeCharter.navigatorModel) {
              copilot.updateCharter({ sessionId: sid, charterId: activeCharter.id, driverModel: liveActualDriver });
              activeCharter.driverModel = liveActualDriver;
            }
            const targetDriver = activeCharter?.navigatorModel || null;
            let modelSwitched = false;
            if (sid && targetDriver) {
              const sw = await selectLiveModel(ctx, sid, targetDriver);
              modelSwitched = sw.switched;
              if (!modelSwitched) {
                sendJson(res, 400, { error: `Could not switch live session model to ${targetDriver}: ${sw.error || 'unknown error'}`, modelSwitched: false });
                return;
              }
            }
            const out = copilot.swapRolesManual(body.charterId || null, body.reason || 'Manual swap from Pair panel', sid);
            let delivery = null;
            if (sid && out.currentDriver && body.notifySession !== false) {
              const vid = out.verdict?.id ? ` · ${out.verdict.id}` : '';
              const handoff = `[NAVIGATOR · swap_roles${vid}] (${out.currentNavigator})\nRoles swapped live: you (${out.currentDriver}) are now the active Driver; ${out.currentNavigator} is now watching as Navigator. Continue cleanly.`;
              delivery = await promptLiveSession(ctx, sid, handoff, { mode: 'steer' });
            }
            sendJson(res, 200, { ...out, modelSwitched, delivery });
            return;
          }

          if (subPath === 'review') {
            const sid = body.sessionId || null;
            const digest = copilot.buildNavigatorDigest(body.charterId || null, sid);
            const llmRes = await evaluateNavigator({
              reason: body.reason || 'Manual Navigator review triggered from Pair panel',
              digest,
              model: digest.navigatorModel,
            });
            if (llmRes.skipped) {
              sendJson(res, 200, llmRes);
              return;
            }
            const applied = copilot.submitVerdict({
              charterId: digest.charterId,
              sessionId: digest.sessionId,
              decision: llmRes.decision,
              note: llmRes.note,
              newPlan: llmRes.newPlan,
              skipBridge: true,
            });
            let modelSwitched = false;
            let delivery = null;
            const resolvedSid = sid || applied.verdict?.sessionId;
            if (resolvedSid && applied.verdict?.decision === 'swap_roles' && applied.currentDriver) {
              const sw = await selectLiveModel(ctx, resolvedSid, applied.currentDriver);
              modelSwitched = sw.switched;
            }
            if (resolvedSid && applied.verdict && applied.verdict.decision !== 'approve_continue') {
              delivery = await promptLiveSession(ctx, resolvedSid, formatNavigatorChatSteer(applied.verdict, { modelSwitched, newDriver: applied.currentDriver }), { mode: 'steer' });
            }
            sendJson(res, 200, { ...applied, llmResult: llmRes, modelSwitched, delivery });
            return;
          }

          sendJson(res, 404, { error: `Unknown endpoint: ${subPath}` });
        } catch (err) {
          sendJson(res, 400, { error: err?.message || 'Request failed' });
        }
      },
    }));
  });
}
