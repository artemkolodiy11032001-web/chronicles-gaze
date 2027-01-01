:root {
  --bg: #12100e; --panel: #1d1916; --panel-light: #2a241f;
  --gold: #d4af37; --gold-dim: #8a7020; --text: #e8e0d5;
  --text-muted: #9c9286; --accent-blue: #4a90e2; --accent-green: #27ae60;
  --accent-red: #c0392b; --accent-purple: #9b59b6; --border: #38302a;
  --font-scale: 1;
}
* { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
body { background: var(--bg); color: var(--text); height: 100dvh; display: flex; flex-direction: column; overflow: hidden; padding-top: env(safe-area-inset-top); padding-bottom: env(safe-area-inset-bottom); }
header { background: var(--panel); border-bottom: 1px solid var(--border); padding: 7px 10px; display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-shrink: 0; }
.world-time { font-size: calc(12px * var(--font-scale)); font-weight: 700; color: var(--gold); }
.world-sub { font-size: calc(10px * var(--font-scale)); color: var(--text-muted); }
.header-actions { display: flex; gap: 5px; align-items: center; flex-shrink: 0; }
.icon-btn { background: var(--panel-light); border: 1px solid var(--border); color: var(--text); padding: 5px 8px; border-radius: 8px; font-size: calc(11px * var(--font-scale)); cursor: pointer; white-space: nowrap; }
.icon-btn:disabled { opacity: 0.4; cursor: default; }
.icon-btn.gold { border-color: var(--gold-dim); color: var(--gold); }
.danger-btn { background: rgba(192, 57, 43, 0.16); border: 1px solid var(--accent-red); color: #f5b7b1; padding: 6px 10px; border-radius: 8px; font-size: calc(11px * var(--font-scale)); cursor: pointer; }
.party-bar { display: flex; gap: 6px; padding: 6px 10px; background: #171411; border-bottom: 1px solid var(--border); overflow-x: auto; flex-shrink: 0; }
.party-card { background: var(--panel); border: 1px solid var(--border); border-radius: 9px; padding: 5px 9px; min-width: 126px; cursor: pointer; flex-shrink: 0; }
.party-card.selected { border-color: var(--gold); background: var(--panel-light); }
.party-card.downed { opacity: 0.5; border-color: var(--accent-red); }
.party-name { font-size: calc(12px * var(--font-scale)); font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.party-meta { font-size: calc(10px * var(--font-scale)); color: var(--text-muted); margin-top: 2px; display: flex; justify-content: space-between; gap: 4px; }
.mini-bars { display: flex; gap: 3px; margin-top: 4px; }
.mini-bar { flex: 1; height: 4px; background: var(--bg); border-radius: 2px; overflow: hidden; }
.mini-bar > div { height: 100%; }
.tabs { display: flex; background: var(--panel); border-bottom: 1px solid var(--border); flex-shrink: 0; }
.tab { flex: 1; text-align: center; padding: 8px 4px; font-size: calc(12px * var(--font-scale)); font-weight: 600; color: var(--text-muted); cursor: pointer; border-bottom: 2px solid transparent; white-space: nowrap; }
.tab.active { color: var(--gold); border-bottom-color: var(--gold); }
main { flex: 1; overflow: hidden; position: relative; display: flex; flex-direction: column; }
.view { display: none; flex: 1; flex-direction: column; overflow: hidden; }
.view.active { display: flex; }
.news-ticker { background: rgba(212, 175, 55, 0.08); border-bottom: 1px solid var(--border); padding: 4px 10px; font-size: calc(11px * var(--font-scale)); color: var(--gold); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer; flex-shrink: 0; }
.story-feed { flex: 1; overflow-y: auto; padding: 10px 12px; display: flex; flex-direction: column; gap: 9px; }
.msg { padding: 9px 11px; border-radius: 10px; font-size: calc(13px * var(--font-scale)); line-height: 1.46; }
.msg.world { background: var(--panel); border-left: 3px solid var(--gold-dim); }
.msg.player { background: rgba(74, 144, 226, 0.16); border-right: 3px solid var(--accent-blue); align-self: flex-end; max-width: 88%; color: #cfe4ff; }
.msg.thought { background: rgba(212, 175, 55, 0.1); border-left: 3px solid var(--gold); font-style: italic; }
.msg.system { background: transparent; border: 1px dashed var(--border); font-size: calc(11px * var(--font-scale)); color: var(--text-muted); text-align: center; }
.msg-head { font-size: calc(10px * var(--font-scale)); color: var(--text-muted); margin-bottom: 3px; display: flex; justify-content: space-between; }
.scene-strip { padding: 5px 10px; background: #191512; border-top: 1px solid var(--border); display: flex; align-items: center; gap: 6px; overflow-x: auto; font-size: calc(11px * var(--font-scale)); flex-shrink: 0; }
.chip { background: var(--panel-light); border: 1px solid var(--gold-dim); color: var(--gold); padding: 3px 8px; border-radius: 12px; white-space: nowrap; cursor: pointer; }
.controls { background: var(--panel); border-top: 1px solid var(--border); padding: 7px 10px; display: flex; flex-direction: column; gap: 6px; flex-shrink: 0; }
.action-bar { display: flex; gap: 5px; overflow-x: auto; }
.input-row { display: flex; gap: 6px; }
input[type="text"], input[type="number"], select, textarea { background: var(--bg); border: 1px solid var(--border); color: var(--text); padding: 7px 9px; border-radius: 8px; font-size: calc(12px * var(--font-scale)); outline: none; width: 100%; }
.secret-field { -webkit-text-security: disc; }
.send-btn { background: var(--gold); color: #12100e; font-weight: 700; border: none; padding: 0 13px; border-radius: 8px; cursor: pointer; font-size: calc(12px * var(--font-scale)); white-space: nowrap; }
.send-btn:disabled { opacity: 0.4; }
.map-container { flex: 1; position: relative; background: #181410; overflow: hidden; touch-action: none; }
#worldMap { width: 100%; height: 100%; }
.scroll-pane { flex: 1; padding: 12px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; font-size: calc(12px * var(--font-scale)); }
.card-box { background: var(--panel); border: 1px solid var(--border); border-radius: 10px; padding: 11px; }
.footer-bar { background: #0d0b0a; border-top: 1px solid var(--border); padding: 7px 10px; display: flex; gap: 6px; flex-shrink: 0; }
.footer-bar button { flex: 1; padding: 8px 6px; font-size: calc(11px * var(--font-scale)); }
.modal { display: none; position: fixed; inset: 0; background: rgba(0,0,0,0.85); z-index: 100; align-items: center; justify-content: center; padding: 12px; }
.modal.open { display: flex; }
.modal-content { background: var(--panel); border: 1px solid var(--gold-dim); border-radius: 12px; padding: 14px; width: 100%; max-width: 500px; max-height: 90dvh; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; }
.modal h3 { color: var(--gold); font-size: calc(15px * var(--font-scale)); }
.modal h4 { color: var(--gold); font-size: calc(12px * var(--font-scale)); border-top: 1px solid var(--border); padding-top: 8px; }
.modal label { font-size: calc(11px * var(--font-scale)); color: var(--text-muted); display: block; margin-bottom: 3px; }
.grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.chk-row { display: flex; align-items: center; gap: 6px; font-size: calc(12px * var(--font-scale)); cursor: pointer; }
.slot-row { background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: 8px; display: flex; flex-direction: column; gap: 5px; }
.slot-btns { display: flex; gap: 5px; }
.slot-btns button { flex: 1; }
