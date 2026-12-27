
        let currentTab = 'home';
        let currentSelectedItem = null;
        let currentKind = null;          // 'project' | 'token'
        let expandedTokenId = null;      // 早期CA库行下展开详情（2026-12-12 Ava：向下展开不向右滑）
        let expandedProjectId = null;
        let premiumShowAll = false;
        let officialObserveOpen = true; // 官方号观察默认展开最新10条（2026-12-25 Ava：早期库项目少了，折叠默认打开）
        let officialObserveAll = false; // 观察区展开后先最新10条、其余再折叠 // 精选折叠露15条(2026-12-13 Ava对齐早期库)    // 早期项目库行下展开详情（2026-12-12 Ava：套用CA库统一版）
        let lastSync = new Date();

        function loadJSON(key, fallback) {
            try {
                const raw = localStorage.getItem(key);
                return raw ? JSON.parse(raw) : fallback;
            } catch (e) { return fallback; }
        }
        function saveJSON(key, value) {
            try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
        }

        function noYear(s) { return String(s == null ? '' : s).replace(/\b20\d{2}-(\d{2}-\d{2})/g, '$1').replace(/\b20\d{2}\/(\d{2}\/\d{2})/g, '$1').replace(/\b20\d{2}-(?=[a-z])/g, ''); }
        function escH(s) { return noYear(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
        function symName(x) { x = x || {}; const clean = v => { v = String(v == null ? '' : v).trim(); return (v === '—' || v === '-') ? '' : v; }; const full = clean(x.fullName || x.name || x.displayName); let short = clean(x.symbol || x.ticker); if (!short && clean(x.displayName) && clean(x.displayName) !== full) short = clean(x.displayName); const norm = v => v.replace(/^\$/, '').toLowerCase().replace(/\s+/g, ''); if (!short || norm(short) === norm(full)) return full || short; if (!full) return short; return short + ' / ' + full; }
        function safeHref(u) { u = String(u || '').trim(); return /^https?:\/\//i.test(u) ? u.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;') : '#'; }
        function jsArg(v) { return escH(JSON.stringify(String(v == null ? '' : v))); }
        const PAGE_STEP = 20;
        const pageState = { riskT: 20, riskP: 20, oldT: 20, oldP: 20, search: 99999, alllib: 20 };
        function resetPageState() { Object.keys(pageState).forEach(k => pageState[k] = (k === 'search' ? 99999 : PAGE_STEP)); }
        function showMore(key) { pageState[key] += PAGE_STEP; renderContent(); }
        function roFilterActive(page) { const f = roFilters[page]; return f && Object.keys(f).some(k => k !== 'sort' && f[k] !== 'all'); }
        function effLimit(page, key, total) { return roFilterActive(page) ? total : pageState[key]; }
        const roFilters = { risk: { src: 'all', age: 'all', cat: 'all', dev: 'all', sort: 'time' }, old: { src: 'all', age: 'all', cat: 'all', dev: 'all', sort: 'time' } }; // 高风险/老项目一律抓取时间倒序最新在上(2026-12-14 Ava)
        function setRoFilter(page, key, val) { roFilters[page][key] = val; if (page === 'risk') { pageState.riskT = PAGE_STEP; pageState.riskP = PAGE_STEP; } else { pageState.oldT = PAGE_STEP; pageState.oldP = PAGE_STEP; } renderContent(); }
        const CAT_NORM = { 'DeFi/交易': '去中心化金融', 'DeFi/流动性基础设施': '去中心化金融', '基建/工具': '基建/协议', '区块浏览器': '基建/协议', '协议/标准': '基建/协议', '发射台币': '发射台', '发射台/社区平台': '发射台', '真产品': '产品型', 'List 线索': '未分类', 'TG 线索': '未分类', '关键词条目': '未分类', '手工录入': '未分类', '纯Meme': '纯迷因币', '纯 Meme': '纯迷因币', 'meme': '迷因币', 'DeFi': '去中心化金融' };
        function catNorm(v) { v = (v || '').trim(); if (!v || v === '—') return '未分类'; if (CAT_NORM[v]) return CAT_NORM[v]; if (v.indexOf('开源项目') === 0) return '未分类'; return v; }
        function roTokenMatch(page, t) { const f = roFilters[page];
            if (f.src !== 'all' && (t.src || '—') !== f.src) return false;
            if (f.cat !== 'all' && catNorm(t.reviewCategory || t.category ) !== f.cat) return false;
            if (f.age !== 'all') { const a = parseFloat(t.ageH); const has = !isNaN(a);
                if (f.age === 'le72' && !(has && a <= 72)) return false;
                if (f.age === 'gt72' && !(has && a > 72)) return false;
                if (f.age === 'unknown' && has) return false; }
            if (f.dev !== 'all') { const d = parseInt(t.dev); const has = !isNaN(d);
                if (f.dev === 'le3' && !(has && d <= 2)) return false;
                if (f.dev === 'gt3' && !(has && d >= 3)) return false;
                if (f.dev === 'unknown' && has) return false; }
            return true; }
        function roProjMatch(page, p) { const f = roFilters[page];
            if (f.src !== 'all' && (p.sources || '—') !== f.src) return false;
            if (f.cat !== 'all' && catNorm(p.reviewCategory || p.category ) !== f.cat) return false;
            return true; }
        function roFilterBar(page, toks, projs) { const f = roFilters[page];
            const srcs = [...new Set([...toks.map(t => t.src || '—'), ...projs.map(p => p.sources || '—')])].sort((a, b) => srcRank(a) - srcRank(b) || String(a).localeCompare(String(b)));
            const cats = [...new Set([...toks.map(t => catNorm(t.reviewCategory || t.category)), ...projs.map(p => catNorm(p.reviewCategory || p.category))])].sort();
            const sel = 'bg-dark-800 border border-gray-700 rounded-lg px-2 py-1 text-gray-300 text-xs focus:outline-none';
            const opts = (vals, cur, allLabel) => `<option value="all" ${cur === 'all' ? 'selected' : ''}>${allLabel}</option>` + vals.map(v => `<option value="${escH(v)}" ${cur === v ? 'selected' : ''}>${escH(v)}</option>`).join('');
            return `<button class="m-filter-toggle" onclick="this.nextElementSibling.classList.toggle('open')"><i class="fa-solid fa-filter"></i>${roFilterActive(page) ? '已筛选 · 点开改' : '筛选'}</button><div class="ro-filterbar flex flex-wrap items-center gap-1.5 ml-auto">${roFilterActive(page) ? '<button onclick="_erClearAllFilters()" class="px-2 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs whitespace-nowrap" title="左侧徽章是总数，列表只显筛选后">已筛选 · 清除</button>' : ''}
                <select onchange="setRoFilter(${jsArg(page)},'src',this.value)" class="${sel}">${opts(srcs, f.src, '全部来源')}</select>
                <select onchange="setRoFilter(${jsArg(page)},'age',this.value)" class="${sel}">
                    <option value="all" ${f.age === 'all' ? 'selected' : ''}>全部池龄</option>
                    <option value="le72" ${f.age === 'le72' ? 'selected' : ''}>池龄 ≤72h</option>
                    <option value="gt72" ${f.age === 'gt72' ? 'selected' : ''}>池龄 &gt;72h</option>
                    <option value="unknown" ${f.age === 'unknown' ? 'selected' : ''}>池龄未知</option>
                </select>
                <select onchange="setRoFilter(${jsArg(page)},'cat',this.value)" class="${sel}">${opts(cats, f.cat, '全部类型')}</select>
                <select onchange="setRoFilter(${jsArg(page)},'dev',this.value)" class="${sel}">
                    <option value="all" ${f.dev === 'all' ? 'selected' : ''}>全部发币数</option>
                    <option value="le3" ${f.dev === 'le3' ? 'selected' : ''}>发币 ≤2</option>
                    <option value="gt3" ${f.dev === 'gt3' ? 'selected' : ''}>发币 ≥3</option>
                    <option value="unknown" ${f.dev === 'unknown' ? 'selected' : ''}>发币数未知</option>
                </select>
            </div>`; }
        function moreBar(key, total, shown, colspan) {
            if (total <= shown) return '';
            return `<tr><td colspan="${colspan}" class="py-3 px-3 text-center"><button onclick="event.stopPropagation(); showMore(${jsArg(key)})" class="er-expand">展开更多（已显示 ${shown} / 共 ${total} 条）▾</button></td></tr>`;
        }

        let watchlist = loadJSON('er_watchlist', []);
        let filters = { q: '', chain: 'all', sort: 'serious', uniType: 'all', age: 'all', premiumClass: 'all', nft: 'all' };
        let aiConfig = loadJSON('er_aiconfig', {
            model: 'gpt-4o-mini',
            apiKey: '',
            interval: 15,
            wProduct: 30,
            wFunding: 40,
            wRisk: 30,
            dangerLiq: 10,
            dangerHolder: 40
        });

        const wlKey = (kind, id) => kind + ':' + id;
        const inWatchlist = (kind, id) => watchlist.some(w => w.key === wlKey(kind, id));

        function pad(n) { return String(n).padStart(2, '0'); }
        function hhmmss(d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); }
        function mmdd_hhmm(d) { return pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
        function shortDT(s) {
            if (!s) return '-';
            const m = String(s).match(/\d{2}:\d{2}/);
            const dpart = String(s).slice(5, 10);
            return /^\d{2}-\d{2}$/.test(dpart) ? (m ? dpart + ' ' + m[0] : dpart) : String(s).replace(/^\d{4}-/, '');
        }

        function isFresh30(s) {
            const d = new Date(String(s).replace(' ', 'T'));
            return !isNaN(d) && (Date.now() - d.getTime()) <= 30 * 864e5;
        }

        function projAgeText(s) {
            const d = new Date(String(s).replace(' ', 'T'));
            if (isNaN(d)) return '时间待核';
            return shortDT(s);
        }

        function money(s) {
            if (s === null || s === undefined) return 0;
            const str = String(s);
            const num = parseFloat(str.replace(/[^0-9.\-]/g, ''));
            if (isNaN(num)) return 0;
            const unit = str.match(/[kKmMbB]/);
            const mult = unit ? ({ k: 1e3, K: 1e3, m: 1e6, M: 1e6, b: 1e9, B: 1e9 })[unit[0]] : 1;
            return num * mult;
        }
        function fmtUSD(v) {
            const abs = Math.abs(v);
            if (abs >= 1e9) return (v < 0 ? '-$' : '$') + (abs / 1e9).toFixed(2) + 'B';
            if (abs >= 1e6) return (v < 0 ? '-$' : '$') + (abs / 1e6).toFixed(2) + 'M';
            if (abs >= 1e3) return (v < 0 ? '-$' : '$') + (abs / 1e3).toFixed(1) + 'K';
            return (v < 0 ? '-$' : '$') + abs.toFixed(0);
        }

        const CHAIN_PATH = { Solana: 'sol', sol: 'sol', solana: 'sol', Base: 'base', base: 'base', ETH: 'eth', eth: 'eth', Ethereum: 'eth', ethereum: 'eth', BSC: 'bsc', bsc: 'bsc', bnb: 'bsc', Robinhood: 'robinhood', robinhood: 'robinhood', 'X Layer': 'xlayer', xlayer: 'xlayer', Arbitrum: 'arbitrum', arbitrum: 'arbitrum', Avalanche: 'avalanche', avalanche: 'avalanche', Polygon: 'polygon', polygon: 'polygon', Tron: 'tron', tron: 'tron', Elysium: 'elysium', elysium: 'elysium', HyperEVM: 'hyperevm', hyperevm: 'hyperevm' };
        function gmgnLink(t) {
            if (!t.caFull || String(t.caFull).includes('...')) return null;
            const p = CHAIN_PATH[String(t.gmgnChain || '').trim()] || CHAIN_PATH[String(t.gmgnChain || '').trim().toLowerCase()] || CHAIN_PATH[t.chain] || CHAIN_PATH[String(t.chain || '').toLowerCase()] || CHAIN_PATH[t.chainRaw] || CHAIN_PATH[String(t.chainRaw || '').toLowerCase()];
            return p ? `https://gmgn.ai/${p}/token/${t.caFull}` : null;
        }

        function depthRatio(t) {
            const m = money(t.mcap);
            return m > 0 ? (money(t.liquidity) / m) * 100 : 0;
        }
        function depthLight(pct) {
            if (pct >= 3) return { txt: '深度健康', cls: 'text-emerald-300' };
            if (pct >= 1) return { txt: '深度一般', cls: 'text-gray-300' };
            return { txt: '深度危险', cls: 'text-rose-300' };
        }
        function depthText(t) {
            const m = money(t.mcap);
            const pct = depthRatio(t);
            if (money(t.liquidity) <= 0) return { txt: '暂无流动性数据', cls: 'text-gray-500', pct };
            if (m < 5000 || pct > 100) return { txt: '不适用（市值过小）', cls: 'text-gray-500', pct };
            const l = depthLight(pct);
            return { txt: l.txt, cls: l.cls, pct };
        }
        function depthDisplay(t) {
            const d = depthText(t);
            return d.cls === 'text-gray-500' ? '深度 不适用（市值过小）' : '深度 ' + d.pct.toFixed(1) + '% · ' + d.txt;
        }

        function riskLight(t) {
            const pct = parseFloat(String(t.top10Holders)) || 0;
            const hd = parseFloat(String(t.holdersCum)) || 0;
            const dev = parseInt(t.dev) || 0;
            const abnormal = (t.riskSignals || []).some(s => String(s).includes('异常') || String(s).includes('收割'));
            let level = t.riskLevel;
            if (!level) {
                const bundle = parseFloat(t.bundle) || 0;
                if (abnormal || pct >= (aiConfig.dangerHolder || 40) || dev >= 3 || (hd && hd < 100) || bundle >= 30) level = 'danger';
                else if (pct >= 30 || dev >= 3 || bundle >= 15 || (t.riskSignals || []).some(s => String(s).includes('偏高'))) level = 'neutral';
                else level = 'safe';
            }
            const map = {
                safe:    { label: '安全', cls: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30', dot: 'bg-emerald-400' },
                neutral: { label: '中性', cls: 'bg-dark-700 text-gray-300 border-gray-700', dot: 'bg-gray-400' },
                danger:  { label: '危险', cls: 'bg-rose-500/10 text-rose-300 border-rose-500/30', dot: 'bg-rose-500' }
            };
            return map[level];
        }

        function toast(msg, type) {
            let box = document.getElementById('toastBox');
            if (!box) {
                box = document.createElement('div');
                box.id = 'toastBox';
                box.className = 'fixed bottom-6 right-6 z-50 space-y-2';
                document.body.appendChild(box);
            }
            const color = type === 'err' ? 'border-rose-500/40 text-rose-300' : 'border-gray-700 text-gray-200';
            const el = document.createElement('div');
            el.className = `bg-dark-800 border ${color} px-4 py-2.5 rounded-lg text-xs shadow-2xl opacity-0 transition-opacity duration-200`;
            el.textContent = msg; // 2026-12-13 XSS修复：toast 只显文本，被复制内容不进 HTML
            box.appendChild(el);
            requestAnimationFrame(() => el.style.opacity = '1');
            setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 250); }, 2200);
        }

        function copyText(txt, label) {
            const done = () => toast('✓ ' + (label || '已复制') + '：' + txt);
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(txt).then(done).catch(() => fallbackCopy(txt, done));
            } else { fallbackCopy(txt, done); }
        }
        function fallbackCopy(txt, done) {
            const ta = document.createElement('textarea');
            ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
            document.body.appendChild(ta); ta.select();
            try { document.execCommand('copy'); done(); } catch (e) { toast('复制失败，请手动选中', 'err'); }
            ta.remove();
        }

        function signed(s) {
            const v = money(s);
            return String(s).trim().startsWith('-') ? -v : v;
        }

        function siteHostOf(u) { return String(u || '').replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0].toLowerCase(); }
        let _siteGroups = null;
        function siteGroups() {
            if (_siteGroups) return _siteGroups;
            const m = {};
            (tokensData || []).forEach(t => { const h = siteHostOf(t.web); if (h) (m[h] = m[h] || []).push(t); });
            _siteGroups = m; return m;
        }
        function siteBadge(t) {
            const h = siteHostOf(t && t.web);
            if (!h) return '';
            const g = siteGroups()[h];
            if (!g || g.length < 2) return '';
            return ' <button data-host="' + escH(h) + '" onclick="event.stopPropagation(); filterBySite(this.dataset.host)" class="ml-1 px-1.5 py-0.5 rounded bg-dark-700 text-gray-300 border border-gray-700 text-[10px] hover:bg-dark-700 transition-colors" title="同一官网域名下有 ' + g.length + ' 个不同合约，点击查看全部">同站 ' + g.length + ' 个合约</button>';
        }
        function filterBySite(h) {
            const inp = document.getElementById('searchInput');
            if (inp) inp.value = h;
            applySearch();
        }
        function searchIdentityFields(x) {
            const host = siteHostOf(x.web || x.website || '');
            const xh = String(x.xHandle || x.x_handle || '').replace(/^@/, '')
                || ((String(x.xLink || x.x || x.twitter || x.xUrl || '').match(/(?:x|twitter)\.com\/([A-Za-z0-9_]+)/i) || [])[1] || '');
            return [x.displayName, x.name, x.fullName, x.symbol, x.ticker, host, x.domain, xh]
                .filter(Boolean).map(v => String(v).toLowerCase());
        }
        function searchRank(x, q) {
            const term = String(q || filters.q || '').trim().toLowerCase().replace(/^@+/, '');
            if (!term) return 9;
            const ids = searchIdentityFields(x);
            if (ids.some(v => v === term)) return 0;
            if (ids.some(v => v.startsWith(term))) return 1;
            if (ids.some(v => v.includes(term))) return 2;
            return 3;
        }
        function matchQuery(x) {
            if (!filters.q) return true;
            const hay = [(((decideOf(x)||{}).labels||{}).nft||{}).label || '', x.searchText || '', x.name, x.displayName, x.symbol, x.ticker, x.chain, x.chainRaw, x.category, x.summary, x.web, x.website, x.ca, x.caFull, x.sources, x.source, x.author, x.title, x.desc, x.detail, x.domain, x.xHandle, x.x_handle, x.xLink, x.mechanism, x.judgment, x.status, x.note, x.program_id, x.repo_url, x.upgrade_authority, x.change_value, x.url, x.xUrl, x.pageLabel, (x.contractAddresses || x.contract_addresses || []).join(' '), (x.programIds || []).join(' '), (x.radars || []).join(' '), (x.checks || []).map(c => c.n).join(' ')].filter(Boolean).join(' ');
            const low = hay.toLowerCase();
            const ids = searchIdentityFields(x);
            return filters.q.toLowerCase().split(/\s+/).filter(Boolean).every(term => {
                term = term.replace(/^@+/, '');
                if (/[^\x00-\x7f]/.test(term)) return low.includes(term);
                if (term.length >= 2 && ids.some(v => v.includes(term))) return true;
                const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                if (new RegExp('(^|[^a-z0-9_])' + esc + '($|[^a-z0-9_])').test(low)) return true;
                const caHay = [x.caFull, x.ca, x.program_id, ...(x.contractAddresses || x.contract_addresses || []), ...(x.programIds || [])].filter(Boolean).join(' ').toLowerCase();
                if (term.length >= 6 && /^[a-z0-9]+$/.test(term) && caHay.includes(term)) return true;
                return term.length >= 20 && /^[a-z0-9]+$/.test(term) && [x.detail, x.desc, x.change_value].filter(Boolean).join(' ').toLowerCase().includes(term);
            });
        }
        function visibleProjects() {
            let arr = projectsData.filter(p => officialVerified(p) && !killedHidden(p) && (!decideArchived(p) || inWatchlist("project", p.id)) &&
                (filters.chain === 'all' || chainKey(p.chain) === filters.chain) &&
                (filters.nft === 'all' || (((decideOf(p)||{}).labels||{}).nft||{}).status === filters.nft) &&
                matchQuery(p)
            );
            if (filters.sort === 'score') arr.sort((a, b) => (b.reviewScore != null ? b.reviewScore : -1) - (a.reviewScore != null ? a.reviewScore : -1));
            else if (filters.sort === 'time') arr.sort((a, b) => String(b.firstSeen || '').localeCompare(String(a.firstSeen || '')));
            else arr = sortBySerious(arr);
            return arr;
        }
        function decideOf(x) { const d = x && x.decide; return (d && d.v === 1 && (d.zone === 'early' || d.zone === 'meme' || d.zone === 'risk' || d.zone === 'old') && Array.isArray(d.reasons) && d.premium && d.push && d.discuss && d.labels) ? d : null; }
        function decideState(x) { const d = decideOf(x); if (!d || x.manualRisk || x.manualOld) return '观察'; return d.premium.state || '观察'; }
        function decideArchived(x) { const d = decideOf(x); return !!(d && d.labels.archived7d); }
        function decideComputeSkip(x) { const d = decideOf(x); return d ? (d.labels.computeSkip || '') : ''; }
        function seenAgeH(x) { const v = x.discoveredTime || x.firstSeen; if (!v) return null; const s = String(v).replace(' ', 'T'); const d = new Date(/([zZ]|[+-]\d\d:?\d\d)$/.test(s) ? s : s + '+08:00'); return isNaN(d) ? null : (Date.now() - d.getTime()) / 36e5; }
        function staleUnscored(x, isRisk) { const a = seenAgeH(x); return !!isRisk && x.reviewScore == null && a != null && a > 24; } // 高风险24h内也评分、超24h不评(2026-12-12 Ava)
        function lowSeriousUnscored(x) { return false; } // 认真<60也评分(2026-12-12 Ava恢复)
        const STALE_UNSCORED = '高风险超24h不评分';
        function scoreCls(s, m) { return s == null ? 'text-gray-400' : (s / (m || 100)) >= 0.6 ? 'text-emerald-300' : 'text-rose-300'; }
        function scoreCls300(s, m) { return s == null ? 'text-gray-300' : (s / (m || 100)) >= 0.6 ? 'text-emerald-300' : 'text-rose-300'; }
        function subScore(label, v, light) { return `<span class="${light ? scoreCls300(v) : scoreCls(v)}">${label} ${v != null ? v : '—'}</span>`; }
        function scoreTint(s, strong) { const b = strong ? '/40' : '/30'; return s == null ? 'bg-dark-800/40 border-gray-800' : s >= 60 ? 'bg-emerald-500/10 border-emerald-500' + b : 'bg-rose-500/10 border-rose-500' + b; }
        function memeCraftBadge(x) { const c = x && x.memeCraft; if (!c || !c.grade) return ''; const ev = escH((c.evidence || []).join(' · ')); const cls = (c.grade === '优质迷因币' || c.grade === '优质meme') ? (c.score >= 9 ? 'bg-amber-400/20 text-amber-200 border-amber-400/60 font-bold' : 'bg-dark-700 text-gray-300 border-gray-600 font-bold') : (c.grade === '劣质迷因币' || c.grade === '劣质meme') ? 'bg-rose-500/10 text-rose-300 border-rose-500/30' : (c.grade === '做工待核' || c.grade === '官网存疑') ? 'bg-dark-800 text-gray-400 border-gray-600 border-dashed' : 'bg-dark-700 text-gray-400 border-gray-700'; const label = (c.grade === '优质迷因币' || c.grade === '优质meme') ? '优质迷因币·做工' + `<b class="${scoreCls(c.score, 10)}">${c.score}</b>` : (c.grade === '劣质迷因币' || c.grade === '劣质meme') ? '劣质迷因币·套模板·做工' + `<b class="${scoreCls(c.score, 10)}">${c.score}</b>` : (c.score != null ? c.grade + '·做工' + `<b class="${scoreCls(c.score, 10)}">${c.score}</b>` : c.grade); return `<span class="px-1.5 py-0.5 rounded border text-[10px] ${cls}" title="${ev}">${label}</span>`; }
        function memeEvidenceShort(ev) { return (ev || []).map(e => String(e).replace(/^定制素材(\d+)$/, '定制$1').replace(/^专属素材(\d+)$/, '专属$1').replace(/^meme\/pfp系列(\d+)$/, '系列$1').replace(/^子页面(\d+)$/, '子页$1').replace(/^头像包\/媒体区$/, '头像包').replace(/^动效结构$/, '动效').replace(/^出口齐全$/, '出口').replace(/^正文(\d+)字$/, '$1字')).join(' · '); }
        function seriousBadge(x) { const sr = x && x.serious; if (!sr) return ''; if (sr.pending || sr.score == null) return '<span class="px-1.5 py-0.5 rounded border border-dashed bg-dark-800 text-gray-400 border-gray-600 text-[10px]" title="新条目认真分待官网判定补齐">认真待核</span>'; const cls = sr.score >= 75 ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/40 font-bold' : sr.score >= 60 ? 'bg-dark-700 text-gray-300 border-gray-600' : 'bg-rose-500/10 text-rose-300 border-rose-500/30'; return `<span class="px-2 py-1 rounded border text-sm leading-none ${cls}" title="认真分=官网认真度50+非集团干净度30+官网性质20（${escH(sr.basis || '')}），全板按抓取时间排序·精选须AI≥60·未知≥3不进精选">认真 ${sr.score}</span>`; }
        function axOf(x) { const raw = x && x.ax; if (Array.isArray(raw)) return [0, 1, 2].map(i => raw[i] == null ? null : Number(raw[i])); const parts = String(raw == null ? '' : raw).split(','); return [0, 1, 2].map(i => { const v = (parts[i] || '').trim(); return v === '' ? null : Number(v); }); }
        function axHasCa(x) { if (x && x.kind === 'chain') return false; return !!(x && (x.caFull || x.ca || (x.contractAddresses || []).length || (x.contract_addresses || []).length || (x.cas || []).length)); } function axMainnetNoCa(x) { return !!(x && (x.projectCaStatus === 'mainnet_no_ca' || x.xkitCaStatus === 'mainnet_no_ca' || x.project_ca_status === 'mainnet_no_ca' || x.xkit_ca_status === 'mainnet_no_ca')); }
        function axSeg(x, i, v, low) { const names = ['产品', '团队', '币价']; if (v == null) { const lab = (i === 2 && axMainnetNoCa(x)) ? '币价主网币·无市场数据待核' : (i === 2 && !axHasCa(x)) ? '币价未发币·待核' : names[i] + '待核'; return `<span class="px-1 rounded border border-dashed border-gray-600 text-gray-400">${lab}</span>`; } const isLow = low != null && v === low && v < 50; const cls = isLow ? 'bg-rose-500 text-white border-rose-300 font-extrabold' : v < 50 ? 'bg-orange-500/15 text-orange-300 border-orange-400/50 font-bold' : v >= 60 ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/40 font-bold' : 'bg-dark-700 text-gray-200 border-gray-500 font-semibold'; return `<span class="px-1 rounded border ${cls}"${isLow ? ' title="短板轴：三轴里最低且<50（影子门会拦，暂不拦精选/推送）"' : ''}>${names[i]}${v}</span>`; }
        function axBadge(x) { const ax = axOf(x); const vals = ax.filter(v => v != null); const low = vals.length ? Math.min.apply(null, vals) : null; const total = (x && x.reviewScore != null) ? x.reviewScore : (x && x.ai_score != null ? x.ai_score : null); return `<span class="inline-flex items-center gap-1 text-[11px] leading-tight whitespace-nowrap" title="三轴分（每轴0-100）：产品=真实度/新鲜度/官网判定/做工/新玩法；团队=认真分+可信度；币价=资金面/讨论真人/族谱/聪明钱/流动性市值持币。缺数据待核不编造，未发币币价待核。短板门影子记账中，不拦精选/推送/分区">${ax.map((v, i) => axSeg(x, i, v, low)).join('<span class="text-gray-600">·</span>')}${total != null ? `<span class="text-[10px] text-gray-500 font-mono">总${total}</span>` : ''}</span>`; }
        function axBarsHtml(x) { const ax = axOf(x); const vals = ax.filter(v => v != null); const low = vals.length ? Math.min.apply(null, vals) : null; const rows = [['产品分', '东西行不行：AI真实度45+新鲜度20+做工25+官网判定10，深审真新+8，空壳封顶25'], ['团队分', '人行不行：认真分70%+可信度30%（可信待核不算），无认真分用开发者/集团/同推特拼'], ['币价分', '币的软指标：AI资金面40+讨论真人20+族谱15+聪明钱净买10+流动性/市值/持币15，未发币待核']].map((r, i) => { const v = ax[i]; const isLow = v != null && low != null && v === low && v < 50; const barCls = v == null ? 'bg-gray-700' : isLow ? 'bg-rose-500' : v < 50 ? 'bg-orange-400' : v >= 60 ? 'bg-emerald-400' : 'bg-gray-400'; const lab = v == null ? ((i === 2 && axMainnetNoCa(x)) ? '主网币·无市场数据待核' : (i === 2 && !axHasCa(x)) ? '未发币·待核' : '待核') : String(v); return `<div class="flex items-center gap-2 text-[11px]"><span class="w-12 shrink-0 ${isLow ? 'text-rose-300 font-extrabold' : 'text-gray-300 font-semibold'}">${r[0]}</span><span class="flex-1 h-2 rounded bg-dark-700 overflow-hidden"><span class="block h-full rounded ${barCls}" style="width:${v == null ? 0 : v}%"></span></span><span class="w-16 shrink-0 font-mono ${isLow ? 'text-rose-300 font-extrabold' : v == null ? 'text-gray-500' : 'text-gray-200'}">${lab}${isLow ? ' 短板' : ''}</span></div><div class="text-[10px] text-gray-500 ml-14">${r[1]}</div>`; }).join(''); return `<div class="space-y-1"><div class="text-[11px] text-gray-400 font-semibold">三轴分（不能只有一个分数）<span class="text-gray-500 font-normal"> · 短板门影子记账中，暂不拦精选/推送/分区，两周对账请 Ava 拍板</span></div>${rows}</div>`; }
        function conclusionLine(x) { const d = decideOf(x); if (!d) return '<div class="mt-1 text-[11px] leading-snug font-semibold text-gray-400">🧭 判定待核</div>'; const c = d.labels.conclusion || ''; if (!c) return ''; const cls = c.includes('复评确认不碰') ? 'text-gray-400' : /复评推翻|不碰|高风险|存疑|待核/.test(c) ? 'text-rose-300' : 'text-emerald-300'; return `<div class="mt-1 text-[11px] leading-snug font-semibold ${cls}" title="${escH(d.premium.block || c)}">🧭 ${escH(c)}</div>`; }
        function premiumBlockBadge(x) { const d = decideOf(x); return (d && d.premium.block) ? `<div class="mt-1"><span class="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/30 text-[10px]">${escH(d.premium.block)}</span></div>` : ''; }
        function marketingBadge(x) { const d = decideOf(x); const m = (d && d.labels && d.labels.marketing) || x.marketing_label || ''; return m ? `<div class="mt-1"><span class="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/30 text-[10px]" title="同域名24h内多个作者同推，营销嫌疑·疑似协同营销：照常上板，但不推TG不进精选；开发者具名且非营销真人够5人后解除">⚠ ${escH(m)}</span></div>` : ''; }
        function observeBadge(x) { const d = decideOf(x); return (d && d.labels.observeReason) ? `<div class="mt-1"><span class="px-1.5 py-0.5 rounded bg-dark-700 text-gray-300 border border-gray-600 text-[10px]">${escH(d.labels.observeReason)}</span></div>` : ''; }
        function credBadge(x) { const cr = x && x.cred; if (!cr) return ''; const dc = escH(cr.dev_class || '匿名无痕迹'), sc2 = escH(cr.social_class || '接近零'); if (cr.pending || cr.score == null) return `<span class="px-2 py-0.5 rounded border border-dashed bg-rose-500/10 text-rose-300 border-rose-500/40 text-[11px] font-semibold" title="可信度复盘: ${escH(cr.basis || '可信待核')}">待核·${dc}/${sc2}</span>`; const cls = cr.score >= 75 ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/40' : cr.score >= 60 ? 'bg-dark-700 text-gray-200 border-gray-500' : 'bg-rose-500/10 text-rose-300 border-rose-500/30'; return `<span class="px-2 py-0.5 rounded border text-[11px] font-semibold ${cls}" title="可信度=开发者50+社交圈50（${escH(cr.basis || '')}）">可信${cr.score}·${dc}/${sc2}</span>`; }
        function seriousScore(x) { return (x && x.serious && x.serious.score != null) ? x.serious.score : null; }
        function sortBySerious(list) { return list.slice().sort((a, b) => { const sa = seriousScore(a), sb = seriousScore(b); if (sa == null && sb == null) return 0; if (sa == null) return 1; if (sb == null) return -1; return (sb - sa) || String(b.discoveredTime || b.firstSeen || '').localeCompare(String(a.discoveredTime || a.firstSeen || '')); }); }
        function sortByFetchTime(list) { return list.slice().sort((a, b) => String(b.discoveredTime || b.firstSeen || '').localeCompare(String(a.discoveredTime || a.firstSeen || ''))); } // 抓取时间倒序
        function isGithubItem(x) { return !!(x && (x.lineRef === 'github' || /github/i.test(x.sources || x.src || ''))); }
        function earlyTimeOrder(list) { return [...sortByFetchTime(list.filter(x => !isGithubItem(x))), ...sortByFetchTime(list.filter(isGithubItem))]; } // 早期库抓取最新在前，GitHub组沉底保留、组内时间倒序(2026-12-14 Ava)
        function isSeriousRisk(x) { const v = seriousScore(x); return v != null && v >= 75; }
        function mentionBadge(x) { const n = (x && x.mentionCount) || 0; if (n < 2) return ''; const by = x.mentionBy || {}; const tip = '来源出现共 ' + n + ' 次：' + Object.keys(by).map(k => k + '×' + by[k]).join(' ') + '（同帖去重·GMGN按日·聪明钱按信号段）'; const cls = n >= 5 ? 'bg-orange-400/20 text-orange-200 border-orange-400/60 font-bold' : 'bg-dark-700 text-gray-300 border-gray-600'; return `<span class="px-1.5 py-0.5 rounded border text-[10px] whitespace-nowrap shrink-0 ${cls}" title="${escH(tip)}">出现×${n}</span>`; }
        function sameCaBadge(x) { const peers = (x && x.sameCaPeers) || []; if (!peers.length) return ''; return peers.map(pr => `<button onclick="event.stopPropagation();${pr.kind === 'token' ? 'openTokenDetail' : 'openProjectDetail'}(${jsArg(pr.id)})" class="px-1.5 py-0.5 rounded border text-[10px] whitespace-nowrap shrink-0 bg-dark-700 text-gray-200 border-gray-500 hover:bg-dark-600" title="同CA另有${peers.length}条（各渠道各一条不合并），点击看对方">同CA另有${peers.length}条·${escH(pr.channel || '')}·AI${pr.score != null ? escH(pr.score) : '待评'}·${escH(pr.zoneLabel || '')}</button>`).join(''); }
        const _SHARED_ROOT_SUFFIX = ['github.io','vercel.app','netlify.app','pages.dev','gitbook.io','notion.site','notion.so','workers.dev','web.app','firebaseapp.com','herokuapp.com','onrender.com','railway.app','fly.dev','deno.dev','hf.space','x.com','twitter.com','t.me','discord.gg','linktr.ee','gmgn.ai','dexscreener.com'];
        function rootDomainOf(u) { const h = String(u || '').replace(/^https?:\/\//, '').split('/')[0].split(':')[0].toLowerCase().replace(/^www\./, ''); if (!h || _SHARED_ROOT_SUFFIX.some(x => h === x || h.endsWith('.' + x))) return ''; const parts = h.split('.').filter(Boolean); if (parts.length <= 2) return h; if (['co','com','org','net'].includes(parts[parts.length - 2]) && parts[parts.length - 1].length === 2) return parts.slice(-3).join('.'); return parts.slice(-2).join('.'); }
        function sameRootBadge(p) { const root = rootDomainOf(p && (p.website || p.web)); if (!root) return ''; const peers = baseProjects().filter(q => q.id !== p.id && rootDomainOf(q.website || q.web) === root); return peers.map(q => `<button onclick="event.stopPropagation();openProjectDetail(${jsArg(q.id)})" class="px-1.5 py-0.5 rounded border text-[10px] whitespace-nowrap shrink-0 bg-dark-700 text-gray-200 border-gray-500 hover:bg-dark-600" title="同根域名 ${escH(root)} 同项目另一条（展示分组，判定/计数/推送保持两条），点击看对方">同项目另一条·${escH(String(q.website || '').replace(/^https?:\/\//, '').split('/')[0])}·AI${q.reviewScore != null ? escH(q.reviewScore) : '待评'}</button>`).join(''); }
        function entryGateBadge(p) { const d = decideOf(p); const g = d && d.labels && d.labels.entryGate; if (!g || !g.pending) return ''; return `<span class="px-1.5 py-0.5 rounded border text-[10px] whitespace-nowrap shrink-0 bg-amber-500/10 text-rose-300 border-rose-500/40 font-bold" title="${escH(g.reason || '待评估')}（只留真新玩法/新发射台）">待评估</span>`; }
        function officialIdentityTxt(om) { const v = String((om && om.identityStatus) || ''); if (!v || v === '官方号待核') return ''; if (/验真|已验|verified/i.test(v)) return '已验真'; if (/待核|pending|unknown/i.test(v)) return '验真待核'; return v; }
        function officialPollBad(om) { const v = String((om && om.pollStatus) || ''); return !!v && !/^(ok|正常|success)$/i.test(v); }
        function officialMonitorLine(p) {
            const om = (p && p.officialMonitor) || {};
            const sm = (p && p.siteMonitor) || {};
            const parts = [];
            if (om.handle) { const idt = officialIdentityTxt(om); parts.push('官方号 @' + om.handle + (idt ? ' ' + idt : '')); }
            else parts.push('官方号待核');
            if (om.handle) parts.push(officialPollBad(om) ? '<span class="text-rose-300 font-bold">官方号监控异常</span>' : (om.pollStatus ? '简介监控正常' : '简介监控待核'));
            parts.push(sm.watching ? '官网监控中' : '官网监控待核');
            if (om.officialCa) parts.push('官方CA已公布');
            else if (!(p && p.ca)) parts.push('未发币等开盘');
            return '<div class="mt-1 text-[10px] leading-snug text-gray-400 break-words" title="官方号简介/置顶/近帖与官网变更监控；开盘动作：等CA核真后自动纸面买$100">' + parts.map(x => x.indexOf('<span') === 0 ? x : escH(x)).join(' · ') + '</div>';
        }
        function twitterRegisteredLine(p) { const om = (p && p.officialMonitor) || {}; const cred = (p && p.cred) || {}; const cx = cred.x || {}; let reg = om.identityStatus === '已验真' ? String(om.registered || '') : ''; if (!/^\d{4}-\d{2}-\d{2}$/.test(reg)) reg = cred.x_verified ? String(cx.joined || '').slice(0, 10) : ''; const handle = om.handle || (cred.x_verified ? (cx.handle || cred.official_x || '') : ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(reg)) { const xu = cred.x_unverified || {}; const xreg = String(xu.joined || '').slice(0, 10); if (/^\d{4}-\d{2}-\d{2}$/.test(xreg)) { const xdays = Math.floor((Date.now() - Date.parse(xreg + 'T00:00:00+08:00')) / 86400000); return `<div class="text-[11px] leading-snug text-gray-400 break-words" title="候选/作者号未互链验真，非官方号不判老项目">官方号待核${xu.handle ? '（候选 @' + escH(xu.handle) + ' 注册 ' + escH(xreg) + '，非官方号）' : ''}</div>`; } return `<div class="text-[11px] leading-snug text-gray-500 break-words">推特注册：待核${handle ? '（@' + escH(handle) + '）' : ''}</div>`; } const days = Math.floor((Date.now() - Date.parse(reg + 'T00:00:00+08:00')) / 86400000); if (!(days >= 0)) return `<div class="text-[11px] leading-snug text-gray-500 break-words">推特注册：待核（日期异常）</div>`; const cls = days > 30 ? 'text-rose-300 font-bold' : 'text-gray-400'; const tag = days > 30 ? ' · >30天老项目' : ''; return `<div class="text-[11px] leading-snug break-words ${cls}" title="官方号注册时间（查老项目：无CA注册>30天移老项目）">推特注册：${escH(reg)}（${days}天）${handle ? ' · @' + escH(handle) : ''}${tag}</div>`; }
        function officialMonitorDetailHtml(p) {
            const om = (p && p.officialMonitor) || {};
            const sm = (p && p.siteMonitor) || {};
            const rows = [
                kvRow('官方号', om.handle ? escH('@' + om.handle) : '官方号待核'),
                kvRow('验真', om.handle ? escH(officialIdentityTxt(om) || '待核') : '待核'),
                kvRow('推特注册', twitterRegisteredLine(p)),
                kvRow('监控状态', officialPollBad(om) ? '<span class="text-rose-300 font-bold">官方号监控异常</span>' : (om.handle ? (om.pollStatus ? '简介监控正常' : '简介监控待核') : '官方号待核')),
                kvRow('上次检查', om.lastPollOkAt ? escH(shortDT(om.lastPollOkAt)) : '待核'),
                kvRow('最近变化', escH(om.recentChange || '无')),
                kvRow('官网监控', sm.watching ? escH('官网监控中' + (sm.lastSeenAt ? ' · 上次检查 ' + shortDT(sm.lastSeenAt) : '')) : '待核'),
                kvRow('开盘动作', om.officialCa ? '官方CA已公布，等核真后自动纸面买$100' : '等CA核真后自动纸面买$100'),
            ];
            return drawerCard(rows.join(''));
        }
        function officialObserveHtml() {
            const _hidden = baseProjects().filter(p => !officialVerified(p));
            const _hHosts = new Set(_hidden.map(p => String(p.website || '').replace(/^https?:\/\//, '').split('/')[0].replace(/^www\./, '').toLowerCase()).filter(Boolean));
            const _hNames = _hidden.map(p => String(p.name || '').trim().toLowerCase()).filter(n => n.length >= 4);
            const rows = (window.officialObserve || []).filter(o => o.identityStatus === '已验真').filter(o => {
                const host = String(o.domain || '').replace(/^www\./, '').toLowerCase();
                if (host && _hHosts.has(host)) return false;
                const nm = String(o.project || '').trim().toLowerCase();
                return !(nm.length >= 4 && _hNames.some(h => h === nm || h.startsWith(nm)));
            });
            if (!rows.length) return '';
            rows.sort((a, b) => String(b.recentChange || b.lastPollOkAt || '').localeCompare(String(a.recentChange || a.lastPollOkAt || '')));
            const shown = officialObserveAll ? rows : rows.slice(0, 10);
            const row = o => `<div class="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2 border-b border-gray-800 text-xs"><span class="font-bold text-gray-200 break-words">${escH(o.project || o.domain || '待核')}</span><span class="text-gray-300">${o.handle ? `<a href="https://x.com/${escH(o.handle)}" target="_blank" rel="noopener" class="hover:text-white hover:underline">@${escH(o.handle)}</a>` : '官方号待核'}</span><span class="text-gray-400">${escH(o.tokenStatus || (o.officialCa ? '官方CA已公布' : '未发币'))}</span><span class="text-gray-500 break-words">${escH(o.recentChange || '最近无变化')}</span></div>`;
            return `<div class="mt-5 bg-dark-800 border border-gray-800 rounded-lg px-3 py-2"><button onclick="officialObserveOpen=!officialObserveOpen;renderContent()" class="w-full text-left text-sm font-bold text-gray-200 py-1">官方号观察（未进早期库，只提醒不买）· 共 ${rows.length} 条 ${officialObserveOpen ? '▾ 收起' : '▸ 展开'}</button>${officialObserveOpen ? shown.map(row).join('') + (rows.length > 10 ? `<button onclick="officialObserveAll=!officialObserveAll;renderContent()" class="er-expand w-full mt-2">${officialObserveAll ? '收起，只看最新10条 ▴' : '展开其余 ' + (rows.length - 10) + ' 条 ▾'}</button>` : '') : ''}</div>`;
        }
        function mentionDetailTxt(x) { const n = (x && x.mentionCount) || 0; if (!n) return ''; const by = x.mentionBy || {}; return '共 ' + n + ' 次 · ' + Object.keys(by).map(k => k + '×' + by[k]).join(' ') + '（同帖去重·GMGN按日·聪明钱按信号段）'; }
        function noveltyBadge(x) { if (!x || !x.noveltyWatch) return ''; const r = x.noveltyReview; if (r && r.verdict === '真新玩法重点跟') return `<span class="px-1.5 py-0.5 rounded border text-[10px] whitespace-nowrap shrink-0 bg-emerald-500 text-white border-emerald-300 font-extrabold" title="${escH('新玩法深审：真新玩法重点跟' + (r.new_what ? ' · ' + r.new_what : ''))}">★新玩法重点盯</span>`; if (r && r.verdict) return `<span class="px-1.5 py-0.5 rounded border text-[10px] whitespace-nowrap shrink-0 bg-dark-700 text-gray-400 border-gray-600" title="${escH('新玩法深审结论：' + r.verdict + (r.summary ? ' · ' + r.summary : ''))}">★新玩法·${escH(r.verdict)}</span>`; return `<span class="px-1.5 py-0.5 rounded border text-[10px] whitespace-nowrap shrink-0 bg-gray-100 text-gray-900 border-white font-extrabold" title="首评初判全新（非定论），深审判真新才重点跟（每轮4条）">★玩法初判全新·待深审</span>`; }
        const CA_DISCUSS_GREEN_AUTHORS = 5;
        function discussLatestQual(x) { const d = decideOf(x); return d ? d.discuss.stable : null; } /* 判定值=后端 decide.discuss.stable（近3次合格最高），前端不自算 */
        function discussLegFailPending(x) { const d = decideOf(x); return !!(d && d.discuss.legFailPending); }
        function discussPassed5(x) { const d = decideOf(x); return !!(d && d.discuss.passed); }
        function discussDevSeg(d) { if (!d) return '';
            if (d.thread_v === 2 && d.thread_real_authors != null) return ` · 开发者${d.dev_posts || 0}帖/推文讨论者真${d.thread_real_authors}人`;
            if (d.dev_posts) return ` · 开发者${d.dev_posts}帖/推文讨论者待查`;
            if (d.official_handle) return ' · 开发者0帖/推文讨论者真0人';
            return ' · 开发者待确认'; }
        function discussTip(d) { return DISCUSS_TIP + (d && d.thread_root_url ? ' · 带CA推文：' + d.thread_root_url : (d && d.thread_ca_status === 'no_ca' ? ' · 尚无CA推文' : (d && d.thread_ca_status === 'no_ca_post' ? ' · 官方近30帖无带CA推文' : ''))); }
        const DISCUSS_TIP = '总真人数是多路合并数（搜CA/官网、官方号、评论区等，判定取近3次合格检查最高，够5人才推/精选）；推文讨论者只数开发者/官方带CA的那条推文下面回复的真人（最新一条带CA推文，不是所有推文总和；尚无带CA推文时为0），是子集';
        function caDiscussLine(x) { const d = x && x.caDiscuss; const hasCa = !!(x && (x.caFull || x.ca)); const lab = hasCa ? 'CA讨论' : '官网讨论'; const _dec = decideOf(x);
            if (!_dec) return `<div class="pt-1.5 mt-1 border-t border-gray-800/70 text-[11px] leading-snug text-gray-500 break-words">${lab}：判定待核</div>`;
            if ((!d || d.status !== 'ok') && _dec.labels.discussSkip) return `<div class="pt-1.5 mt-1 border-t border-gray-800/70 text-[11px] leading-snug text-gray-500 break-words">${lab}：跳过（${escH(_dec.labels.discussSkip)}·明确垃圾省算力不查）</div>`;
            if (!d) { const oldStock = _dec.zone === 'old'; return `<div class="pt-1.5 mt-1 border-t border-gray-800/70 text-[11px] leading-snug text-gray-500 break-words">${lab}：待查（${oldStock ? '超72小时存量未查' : '排队中，首评后自动查'}）</div>`; }
            if (d.status !== 'ok') return `<div class="pt-1.5 mt-1 border-t border-gray-800/70 text-[11px] leading-snug text-gray-500 break-words">${lab}：待查（${escH(d.reason || '排队中，下轮重试')}·未达5人压住推/精选）</div>`;
            if (discussLegFailPending(x)) return `<div class="pt-1.5 mt-1 border-t border-gray-800/70 text-[11px] leading-snug text-gray-500 break-words">${lab}：待查（搜索腿失败，下轮重试·未达5人压住推/精选）</div>`;
            const at = d.checked_at ? String(d.checked_at).slice(5, 16).replace('T', ' ') : '';
            const latest = discussLatestQual(x);
            if (latest == null) { const _pre = _dec.discuss ? _dec.discuss.preAuthors : null; return _pre != null ? `<div class="pt-1.5 mt-1 border-t border-gray-800/70 text-[11px] leading-snug break-words ${_pre >= CA_DISCUSS_GREEN_AUTHORS ? 'text-emerald-300 font-semibold' : _pre === 0 ? 'text-rose-300 font-bold' : 'text-orange-300 font-bold'}" title="${escH(discussTip(d))}">${lab}：已查${_pre}人·满1小时复查${discussDevSeg(d)} · 查于 ${escH(at)}</div>` : `<div class="pt-1.5 mt-1 border-t border-gray-800/70 text-[11px] leading-snug text-gray-500 break-words">${lab}：待查（排队中，首评后自动查） · 查于 ${escH(at)}</div>`; }
            const hot = latest >= CA_DISCUSS_GREEN_AUTHORS;
            const cls = hot ? 'text-emerald-300 font-semibold' : latest === 0 ? 'text-rose-300 font-bold' : 'text-orange-300 font-bold';
            return `<div class="pt-1.5 mt-1 border-t border-gray-800/70 text-[11px] leading-snug break-words ${cls}" title="${escH(discussTip(d))}">${lab}：${d.stable_posts != null ? d.stable_posts : (d.human_posts || 0)}帖/真${latest}人${discussDevSeg(d)} · 查于 ${escH(at)}</div>`; }
        function extDiscussLine(x) { const d = x && x.discuss; const base = 'text-[11px] leading-snug mt-1 ';
            if (!d) return x && x.discussWhy ? `<div class="${base}text-gray-500">推特讨论：${escH(x.discussWhy)}</div>` : '';
            if (d.status !== 'ok') { if (d.skip) return `<div class="${base}text-gray-500">推特讨论：跳过（${escH(d.skip)}·明确垃圾省算力不查）</div>`;
                return `<div class="${base}text-gray-500">推特讨论：待查（${escH(d.reason || (d.zone === 'old' ? '超72小时存量未查' : '排队中，首评后自动查'))}）</div>`; }
            const at = d.checked_at ? String(d.checked_at).slice(5, 16).replace('T', ' ') : '';
            if (d.legFailPending) return `<div class="${base}text-gray-500">推特讨论：待查（搜索腿失败，下轮重试）${at ? ' · 查于 ' + escH(at) : ''}</div>`;
            if (d.stable == null) return d.preAuthors != null ? `<div class="${base}${d.preAuthors >= CA_DISCUSS_GREEN_AUTHORS ? 'text-emerald-300 font-semibold' : d.preAuthors === 0 ? 'text-rose-300 font-bold' : 'text-orange-300 font-bold'}" title="${escH(discussTip(d))}">推特讨论：已查${d.preAuthors}人·满1小时复查${discussDevSeg(d)}${at ? ' · 查于 ' + escH(at) : ''}</div>` : `<div class="${base}text-gray-500">推特讨论：待查（排队中，首评后自动查）${at ? ' · 查于 ' + escH(at) : ''}</div>`;
            const hot = d.stable >= CA_DISCUSS_GREEN_AUTHORS;
            const cls = hot ? 'text-emerald-300 font-semibold' : d.stable === 0 ? 'text-rose-300 font-bold' : 'text-orange-300 font-bold';
            return `<div class="${base}${cls}" title="${escH(discussTip(d))}">推特讨论：${d.stable_posts != null ? d.stable_posts : (d.human_posts || 0)}帖/真${d.stable}人${discussDevSeg(d)}${at ? ' · 查于 ' + escH(at) : ''}</div>`; }
        function noveltyDetailHtml(x) { if (!x || !x.noveltyWatch) return ''; const r = x.noveltyReview; if (!r) return `<div class="pt-1.5 mt-1 border-t border-gray-800 text-[11px] leading-relaxed"><span class="text-gray-100 font-bold">★ 新玩法深审</span><span class="text-gray-400"> · 待深审（首评初判全新非定论，深审判真新玩法重点跟才定论，每轮预算4条）</span></div>`; const row = (k, v) => (v && v !== '待核') ? `<div><span class="text-gray-500">${k}</span> <span class="text-gray-200">${escH(v)}</span></div>` : ''; const cls = r.verdict === '真新玩法重点跟' ? 'text-emerald-300' : 'text-gray-300'; return `<div class="pt-1.5 mt-1 border-t border-gray-800 text-[11px] leading-relaxed space-y-0.5"><div><span class="${cls} font-bold">★ 新玩法深审 · ${escH(r.verdict || '')}</span>${r.at ? `<span class="text-gray-500"> · ${escH(String(r.at).slice(5, 16).replace('T', ' '))}</span>` : ''}</div>${row('新在哪', r.new_what)}${row('与已有差在哪', r.vs_existing)}${row('谁在做', r.who)}${row('资金', r.capital)}${row('结论', r.summary)}${r.tg_blocked_reason ? `<div><span class="text-red-300">未推TG</span> <span class="text-gray-300">${escH(r.tg_blocked_reason)}（只落板★重点盯）</span></div>` : ''}</div>`; }
        function whaleWhyTxt(w) { return ({q:'查询中',nc:'未发币（无CA）',bc:'地址待核',ch:'查不了',nm:'无匹配',mn:'已上线主网币·无合约CA',m1:'查询中',md:'查询中',q1:'查询中',lp:'查询中',nd:'查询中',nc2:'未发币（无CA）'})[w] ?? (['查询中','未发币（无CA）','地址待核','查不了','无匹配','已上线主网币·无合约CA'].includes(w) ? w : (w ? '查询中' : '')); } function whaleBadge(x) { if (x && (x.oldSimpleOnly || x.zone === 'old')) return `<span class="whale-badge px-2 py-0.5 rounded border bg-dark-800 text-gray-400 border-gray-600 text-[12px] font-semibold" title="老项目只保留简单资料，不查AI/讨论/软指标/行情">老项目·只简单资料</span>`; let w = x && x.whale; if ((!w || !w.tier) && x && x.whaleTier && !String(x.whaleTier).startsWith('?')) w = {tier: x.whaleTier}; if (!w || !w.tier) { const why = whaleWhyTxt((x && x.whaleWhy) || (x && x.whaleTier && String(x.whaleTier).startsWith('?') ? x.whaleTier.slice(1) : '')) || ((x && (x.ca || x.caFull || (x.contract_addresses || []).length)) ? '查询中' : '未发币（无CA）'); const tip = why === '查询中' ? '正在查，查完自动换标签，现在不能当没庄家看' : why === '已上线主网币·无合约CA' ? '自有主网币已上线，但没有合约地址；不认市面同名合约，无市场/族谱数据' : why === '未发币（无CA）' ? '还没有合约地址，发币后自动查' : why === '地址待核' ? '合约地址或所在链还没核清，核清后自动查' : why === '无匹配' ? '已匹配已有族谱记录，没对上；高风险/老项目只匹配不真查，不能理解成肯定没庄家' : '这条链暂时查不了族谱'; return `<span class="whale-badge px-2 py-0.5 rounded border border-dashed bg-dark-800 text-gray-400 border-gray-500 text-[12px] font-semibold" title="${escH(tip)}"><span class="whale-badge-tier">${escH(why)}</span></span>`; } const dtier = w.dtier || (['大庄','中庄','小庄','弱痕迹','灰色'].includes(w.tier) ? w.tier : w.tier === '无庄' ? '无匹配' : '小庄'); const cls = dtier === '大庄' ? 'bg-emerald-500 text-white border-emerald-300 font-extrabold shadow-lg shadow-emerald-500/50' : dtier === '中庄' ? 'bg-emerald-200 text-emerald-950 border-emerald-100 font-extrabold' : dtier === '小庄' ? 'bg-gray-100 text-gray-900 border-white font-extrabold' : dtier === '弱痕迹' ? 'bg-teal-700 text-white border-dashed border-teal-300 font-bold' : dtier === '灰色' ? 'bg-gray-600 text-white border-dashed border-gray-400 font-bold' : 'bg-gray-800 text-gray-200 border-gray-500 font-bold'; const tierTxt = dtier; const raw = String(w.label || ''); const pm = raw.match(/←\s*(.+)$/); let detTxt = pm ? pm[1].trim() : ''; const hasProfit = /\$/.test(detTxt); if (hasProfit && !detTxt.includes('核心合计')) detTxt += ' · 核心合计'; const tip = ['族谱庄家档', tierTxt, tierTxt === '无匹配' ? '查过了：赚钱钱包没对上族谱已知庄家钱包，可能是未收录庄家/散户/机器人，不能理解成肯定没庄家' : '', w.dtier2 ? '强弱 ' + w.dtier2 : '', w.status ? '状态 ' + w.status : '', hasProfit ? '代表作盈利为多核心钱包合计，易高估，只作量级参考' : '', w.org || '', w.fl || '', w.core != null ? '核心命中 ' + w.core : '', w.checked_at || w.asof ? '上次查 ' + (w.checked_at || w.asof) + '（北京时间）' : '', w.net != null ? '净买入 $' + Math.round(w.net) + (w.win != null ? '（窗 ' + Math.round(w.win) + ' 分钟）' : '') : '', w.act || ''].filter(Boolean).join(' · '); return `<span class="whale-badge px-2 py-0.5 rounded border text-[13px] leading-tight whale-tier ${cls}" title="${escH(tip)}"><span class="whale-badge-tier">${escH(tierTxt)}</span>${detTxt ? `<span class="whale-badge-detail">${escH(detTxt)}</span>` : ''}</span>`; }
        function fmtUsdSm(v) { return v == null ? '—' : Math.abs(v) >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M' : Math.abs(v) >= 1e3 ? '$' + Math.round(v / 1e3) + 'K' : '$' + Math.round(v); }
        function smartmoneyBadge(x) { const sm = x && x.smartmoney; const net = x && x.smNet; const _dz = decideOf(x); const inScope = !!_dz && (_dz.zone === 'early' || _dz.zone === 'meme'); let out = '';
            if (inScope && net && net.net_usd != null) { const sell = net.net_usd < 0; const makers = sell ? net.sell_makers : net.buy_makers; const tip = '聪明钱60分钟' + (sell ? '净卖出' : net.net_usd > 0 ? '净买入' : '买卖持平') + ' · 买入 ' + (net.buy_makers ?? '—') + ' 个钱包 ' + fmtUsdSm(net.buy_usd) + ' · 卖出 ' + (net.sell_makers ?? '—') + ' 个钱包 ' + fmtUsdSm(net.sell_usd) + ' · 净额 ' + fmtUsdSm(net.net_usd); out += `<span class="px-1.5 py-0.5 rounded border text-[10px] ${sell ? 'bg-rose-500/10 text-rose-300 border-rose-500/40' : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/40'} font-bold whitespace-nowrap" title="${escH(tip)}">聪明钱${sell ? '净卖' : net.net_usd > 0 ? '净买' : '持平'}×${makers ?? '—'} ${fmtUsdSm(Math.abs(net.net_usd))}</span>`; }
            else if (sm && sm.makers != null) { const tip = '聪明钱集中买入 · ' + sm.makers + ' 个聪明钱钱包同币买入 · 总买入 ' + fmtUsdSm(sm.total_usd) + (sm.window_min != null ? ' · 窗口 ' + sm.window_min + ' 分钟' : '') + (sm.first_at ? ' · 首 ' + shortDT(sm.first_at) : '') + (sm.last_at ? ' · 末 ' + shortDT(sm.last_at) : ''); out += `<span class="px-1.5 py-0.5 rounded border text-[10px] bg-emerald-500/10 text-emerald-300 border-emerald-500/40 font-bold whitespace-nowrap" title="${escH(tip)}">聪明钱×${sm.makers}</span>`; }
            /* 退出侧流动性/持有人徽标2026-12-23隔离:陈旧快照不再渲染,补丁存retired-deadcode-20261223/patches/ */
            return out; }
        function smartmoneyRow(t, kvRow) { const sm = t && t.smartmoney; const net = t && t.smNet; const _dz = decideOf(t); const inScope = !!_dz && (_dz.zone === 'early' || _dz.zone === 'meme');
            if (!inScope) { if (!sm || sm.makers == null) return ''; return kvRow('聪明钱集中', `<span class="text-emerald-300 font-bold">${sm.makers} 个聪明钱集中买入</span><span class="text-gray-300"> · 总买入 ${fmtUsdSm(sm.total_usd)}${sm.window_min != null ? ' · 窗口 ' + sm.window_min + ' 分钟' : ''}</span>`); }
            const dev = t.creatorState || ''; /* dev清仓只认creator_state活线,退出快照2026-12-23隔离 */
            const devTxt = dev === 'closed' ? '<span class="text-rose-300 font-bold">已清仓（卖出）</span>' : dev === 'burned' ? '<span class="text-emerald-300">回购烧币中·未卖出</span>' : (dev === 'zero' || dev === 'zero_unknown') ? '<span class="text-gray-400">持仓0·待核卖出</span>' : dev ? '<span class="text-emerald-300">还持有</span>' : '<span class="text-gray-400">待核</span>';
            const smLine = net && net.net_usd != null ? `<span class="${net.net_usd < 0 ? 'text-rose-300' : 'text-emerald-300'} font-bold">${net.net_usd < 0 ? '净卖出' : net.net_usd > 0 ? '净买入' : '买卖持平'} ${fmtUsdSm(Math.abs(net.net_usd))}</span><span class="text-gray-300"> · 买 ${net.buy_makers ?? '—'} 钱包 ${fmtUsdSm(net.buy_usd)} · 卖 ${net.sell_makers ?? '—'} 钱包 ${fmtUsdSm(net.sell_usd)}（60分钟）</span>` : '<span class="text-gray-400">待核（60分钟内无聪明钱流水）</span>';
            return kvRow('聪明钱净额', `<div class="text-[12px] leading-relaxed">聪明钱 ${smLine}<div>开发者 ${devTxt}</div></div>`); }
        function issueInfoHtml(t) { const devN = parseInt(t.dev); const funder = (t.funder || '').trim(); const parts = [];
            if (funder.includes('集团')) parts.push(`<span class="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/30 font-semibold">${escH(funder)}</span>`);
            else if (funder === '独立') parts.push('<span class="text-emerald-300">独立</span>');
            else if (funder && funder !== '—' && funder !== '未知') parts.push(`<span class="text-gray-300">金主 ${escH(funder)}</span>`);
            else parts.push('<span class="text-gray-500">集团未知</span>');
            if (!isNaN(devN) && devN > 0) parts.push(`<span class="${devN >= 3 ? 'text-rose-300' : 'text-emerald-300'}">发币 ${devN}${devN >= 3 ? '·惯犯' : devN === 1 ? '·首发' : ''}</span>`);
            else parts.push('<span class="text-gray-500">发币未知</span>');
            return `<div class="mt-1.5 text-[11px] font-mono leading-relaxed whitespace-nowrap" title="金主集团 / 开发者发币数">${parts.join(' · ')}</div>`; }
        function whaleActPlain(act) { const m = [['建仓','族谱钱包在买入囤货'],['洗盘','反复买卖震荡、洗出散户'],['拉升','集中买入推高价格'],['派发','高位卖给散户出货'],['净流出','卖出多于买入、资金在撤'],['净买入','买入多于卖出'],['笔数卖压','卖单笔数多、卖压大'],['对倒','自买自卖或没动作观望'],['观望','没动作观望'],['族谱未参与','没查到族谱钱包参与'],['三链均无数据','查不到链上数据'],['复核复活','复查发现族谱钱包']]; for (const [k, v] of m) { if ((act || '').includes(k)) return v; } return ''; }
        function devHistRows(t, kvRow) { const h = t.devHistory; if (!h || !(h.items || []).length) return ''; const fmt = (v) => v == null ? '—' : v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? '$' + Math.round(v / 1e3) + 'K' : '$' + Math.round(v); const lines = h.items.map(i => `<div class="flex gap-2 items-baseline whitespace-nowrap overflow-hidden"><span class="${i.self ? 'text-emerald-300 font-bold' : 'text-gray-200'}">${escH(i.sym)}${i.self ? '（本币）' : ''}</span><span class="text-gray-500 text-[11px]">市值 ${fmt(i.mcap)} · ATH ${fmt(i.ath)}${i.created ? ' · ' + new Date(i.created * 1000).toISOString().slice(5, 10) : ''}${i.open ? ' · 已开盘' : ' · 内盘'}</span></div>`).join(''); const note = `dev ${escH(h.creator || '')} 共发 ${h.dev_real} 个${h.lp_filtered ? '（另 ' + h.lp_filtered + ' 个 LP 代币不算发币，看板发币数已扣除）' : ''}${h.capped ? ' · 列表截断只显最近' : ''}，按 ATH 排序显前 ${h.items.length}`; return kvRow('dev产品目录', `<div class="text-[12px] leading-relaxed">${lines}<div class="text-gray-500 text-[11px] mt-0.5">${escH(note)}</div></div>`); }
        function whaleSection(t, sec, drawerCard, kvRow) { const w = t.whale; if (!w) { const why = whaleWhyTxt(t.whaleWhy) || ((t.ca || t.caFull) ? '查询中' : '未发币（无CA）'); const whyTxt = why === '查询中' ? '正在查，查完自动换标签，现在不能当没庄家看' : why === '已上线主网币·无合约CA' ? '自有主网币已上线，但没有合约地址；不认市面同名合约，无市场/族谱数据' : why === '未发币（无CA）' ? '还没有合约地址，发币后自动挂地址查庄家档' : why === '地址待核' ? '合约地址或所在链还没核清，核清后自动查' : why === '无匹配' ? '已匹配已有族谱记录，没对上；高风险/老项目只匹配不真查，不能理解成肯定没庄家' : '这条链暂时查不了族谱'; return sec('族谱庄家', drawerCard('<div class="text-gray-400 text-[12px]">' + escH(why) + '：' + whyTxt + '。</div>' + smartmoneyRow(t, kvRow) + devHistRows(t, kvRow))); } const netTxt = w.net == null ? '不可回溯（查不到，不等于没买）' : ('$' + Math.round(w.net) + ' · ' + (w.net > 0 ? '净买入方向（买多于卖）' : w.net < 0 ? '净卖出方向（卖多于买）' : '买卖持平') + (w.win != null ? '（窗 ' + Math.round(w.win) + ' 分钟' + (w.win < 30 ? '，太短仅快照' : '') + '）' : '')); const explain = w.tier === '无庄' ? '<div class="text-gray-400 text-[12px]">无匹配：查过了，赚钱钱包没对上族谱已知庄家钱包，可能是未收录庄家/散户/机器人，不能理解成肯定没庄家。</div>' : ''; const detailBits = [w.dtier2 ? '强弱 ' + w.dtier2 : '', w.status ? '状态 ' + w.status : '', (w.checked_at || w.asof) ? '上次查 ' + (w.checked_at || w.asof) + '（北京时间）' : ''].filter(Boolean).join(' · '); return sec('族谱庄家', drawerCard(`
                    ${kvRow('庄家档', `${whaleBadge(t)}${w.core != null ? ' · 核心命中 ' + w.core : ''}`)}
                    ${explain}${detailBits ? kvRow('族谱明细', `<span class="text-gray-400 text-[11px]">${escH(detailBits)}</span>`) : ''}
                    ${w.act ? kvRow('当前动作', `<span class="text-gray-200">${escH(w.act)}</span>${whaleActPlain(w.act) ? '<span class="text-gray-400 text-[11px]">（' + whaleActPlain(w.act) + '）</span>' : ''}`) : ''}
                    ${kvRow('净额方向', `<span class="text-gray-300">${escH(netTxt)}</span>`)}
                    ${w.fleet_count != null ? kvRow('在场车队', `<span class="text-gray-300">${w.fleet_count} 支 · 核心钱包 ${w.fleet_core_wallets ?? '—'} / 总钱包 ${w.fleet_total_wallets ?? '—'}（坟场明细）</span>`) : ''}
                    ${w.org ? kvRow('车队代表作', `<span class="text-gray-400 text-[11px]">${escH(w.org)}</span>`) : (w.fl ? kvRow('车队', `<span class="text-gray-400 text-[11px]">${escH(w.fl)}</span>`) : '')}
                    ${smartmoneyRow(t, kvRow)}
                    ${devHistRows(t, kvRow)}
                `)); }
        function isGoodMeme(x) { return !!(x && x.memeCraft && (x.memeCraft.grade === '优质迷因币' || x.memeCraft.grade === '优质meme')); }
        function memeCapitalOk(x) { const d = decideOf(x); return !!(d && d.labels.memeCapitalOk); } /* 资金确认后端 decide，前端不自算 */
        function memeCraftLine(x) { const c = x && x.memeCraft; if (!c || !c.grade) return ''; return `<div class="text-gray-400">迷因币做工分档 · ${escH(String(c.grade).replace(/meme/gi,'迷因币'))}${c.score != null ? '（做工 <b class="' + scoreCls(c.score, 10) + '">' + c.score + '</b>/10）' : ''}：${escH((c.evidence || []).join(' · '))}${(c.grade === '优质迷因币' || c.grade === '优质meme') && !memeCapitalOk(x) ? '<span class="text-rose-300"> · 未置顶：无匹配无聪明钱（族谱无大/中/小庄且聪明钱无净买，价格起不来）</span>' : ''}</div>`; }
        function siteQualityBadge(x) { const q = x && x.siteQuality; if (!q || q.score == null) return ''; return `<span class="px-1.5 py-0.5 rounded border text-[10px] bg-dark-700 text-gray-300 border-gray-600" title="${escH((q.evidence || []).join(' · '))}">成色 <b class="${scoreCls(q.score, 10)}">${q.score}</b>/10</span>`; }
        function credClassTxt(x) { const cr = x && x.cred; if (!cr) return '可信待核'; return escH(cr.dev_class || '匿名无痕迹') + ' / ' + escH(cr.social_class || '接近零'); }
        function verdictReason(t) { let c = String(t.reviewComment || t.aiAnalysis || '').trim(); if (!c) return '';
            c = c.replace(/^(推翻初评|确认初评[^：:]*|推翻|确认)[：:]/, '');
            const head = c.slice(0, 140); let m;
            if ((m = /域名[^，。；]{0,12}?(\d+)\s*天/.exec(head)) && /老项目/.test(head)) return '域名' + m[1] + '天老项目';
            if (/造假命中|假冒仿盘|傍名牌/.test(head)) return '疑似造假/傍名牌';
            if (/空壳/.test(head)) return '官网空壳';
            if (/无官网(及|无)社交|无官网无社交/.test(head)) return '无官网无社交';
            if (/无官网/.test(head)) return '无官网';
            if ((m = /dev[^，。；]{0,8}?发币[^，。；]{0,6}?(\d+)/i.exec(head)) && +m[1] >= 3) return '开发者发币' + m[1] + '个';
            if (/无可用交易对|无交易对|交易对缺失|无任何交易对/.test(head)) return '无交易对';
            if (/流动性为\$0|流动性[^，。；]{0,8}枯竭/.test(head)) return '流动性枯竭';
            if (/流动性与持币[^，。；]{0,6}极弱/.test(head)) return '流动性持币极弱';
            if (/资金面(极弱|极差|弱|枯竭)/.test(head)) return '资金面弱';
            if ((m = /持币人数仅(\d+)/.exec(head))) return '持币仅' + m[1] + '人';
            if (/波动极大/.test(head)) return '波动极大';
            let first = c.split(/[。；;]/)[0].replace(/^标的(为|属)?/, '');
            if (first.includes('但')) first = first.split('但').slice(1).join('但');
            first = first.split('，')[0].trim();
            return first.length > 18 ? first.slice(0, 18) + '…' : first; }
        function reviewToneCls(res, score) { const r = String(res || '');
            if (r.startsWith('存疑')) return score == null ? 'text-gray-200' : score >= 60 ? 'text-rose-300' : 'text-gray-400';
            return 'text-emerald-300'; }
        function reviewShort(x) { const r = x && x.review;
            if (r && r.reviewed) { const res = String(r.result || ''); const sc = x.reviewScore;
                if (r.score != null) return { lab: String(r.score), cls: scoreCls(r.score), title: res };
                if (res.startsWith('存疑')) { if (sc == null) return { lab: '存疑', cls: 'text-gray-200', title: res + '（首评待评分，评完再定去留）' };
                    return sc >= 60 ? { lab: '推翻', cls: 'text-rose-300', title: '复评推翻首评：' + res } : { lab: '确认不碰', cls: 'text-gray-400', title: '复评确认不碰（首评<60，已移高风险）：' + res }; }
                if (res.startsWith('坐实')) return { lab: '坐实误判', cls: 'text-emerald-300', title: res + '（板子判错，待捞回）' };
                if (res.includes('通过')) return { lab: '✓通过', cls: 'text-gray-400', title: res };
                return { lab: '已复评', cls: 'text-gray-300', title: res }; }
            if (r && r.entered) return { lab: '待复评', cls: 'text-gray-500', title: '进区 ' + r.entered + '，满 1 小时后审' };
            return { lab: '暂无', cls: 'text-gray-600', title: '复评暂无' }; }
        function downgradeBadge(x) { return (x && x.reviewModelDowngraded) ? `<span class="px-1 py-0.5 rounded border text-[10px] font-sans font-semibold whitespace-nowrap bg-amber-500/15 text-amber-300 border-amber-500/50" title="降级分：首选魔塔模型未出分，此分由备用模型 ${escH(x.reviewModel || '未知')} 打出，不进精选/推送，等首选重评">降级分</span>` : ''; }
        function aiRevLine(x) { const v = reviewShort(x); return `<div class="text-[11px] leading-snug mt-0.5 whitespace-nowrap" title="${escH(v.title)}"><span class="text-gray-500">复评</span> <span class="font-semibold ${v.cls}">${v.lab}</span></div>`; }
        function aiDualInline(x) { const v = reviewShort(x); return `<span class="text-[11px] font-mono text-gray-400 whitespace-nowrap" title="${escH(v.title)}">首评 ${x.reviewScore != null ? `<b class="${scoreCls(x.reviewScore)}">${x.reviewScore}</b>` : '<span class="text-gray-500">待评</span>'} · 复评 <span class="font-semibold ${v.cls}">${v.lab}</span>${downgradeBadge(x)}</span>`; }
        function aiScoreCell(t) { const _fj = `<div class="text-[10px] text-gray-500 font-mono mt-0.5" title="首判逐项：真通过/未知放行/未过">首判 ${firstJudgeTxt(t)}</div>`; if (t.reviewScore == null) return `<div class="text-[11px] text-gray-500">${decideComputeSkip(t) ? '首评 跳过（' + escH(decideComputeSkip(t)) + '）' : staleUnscored(t, isRiskToken(t)) ? STALE_UNSCORED : '首评 待评分'}</div>${aiRevLine(t)}${_fj}`;
            const vCls = t.reviewVerdict === '不碰' ? 'text-rose-300' : t.reviewVerdict === '可考虑小仓' ? 'text-emerald-300' : 'text-gray-300';
            const reason = verdictReason(t);
            return `<div class="font-mono font-semibold text-xs leading-none whitespace-nowrap ${scoreCls(t.reviewScore)}"><span class="text-[11px] text-gray-500 font-normal">首评</span> ${t.reviewScore} ${downgradeBadge(t)}</div>${aiRevLine(t)}${t.reviewCategory ? `<div class="text-[11px] text-gray-400 mt-1">${escH(t.reviewCategory)}</div>` : ''}${t.reviewVerdict ? `<div class="text-[11px] leading-snug mt-0.5 ${vCls}" title="${escH(t.reviewComment || t.aiAnalysis || '')}">${escH(t.reviewVerdict)}${reason ? '：' + escH(reason) : ''}</div>` : ''}${_fj}`; }
        function playLineHtml(x) {
            const first = ((x.reviewStruct || {}).play || {});
            const re = (((x.review || {}).struct || {}).play || {});
            const nr = x.noveltyReview || {};
            const deepMap = {'真新玩法重点跟':'全新','改良包装':'改良','复制蹭概念':'复制'};
            let t = '', why = '', src = '';
            if (deepMap[nr.verdict]) { t = deepMap[nr.verdict]; why = nr.new_what || nr.summary || ''; src = '深审'; }
            else if (re.t) { t = re.t; why = re.why || ''; src = '复评'; }
            else if (first.t) { t = first.t; why = first.why || ''; src = '首评'; }
            const cls = t === '全新' ? 'text-emerald-300' : t === '改良' ? 'text-gray-100' : t === '复制' ? 'text-rose-300' : 'text-gray-400';
            const change = (src === '复评' && first.t && first.t !== t) ? `首评${escH(first.t)}→复评` : src;
            const label = t ? `<span class="font-bold ${cls}">${escH(t)}</span>` : '<span class="text-gray-400 font-bold">待核</span>';
            const body = why || (x.reviewScore == null && !t ? '首评未出，玩法待判' : '证据不足，玩法待核');
            return `<div class="mt-1 pt-1 border-t border-gray-800/70 line-clamp-2 break-words text-[11px] leading-snug" title="${escH('玩法（' + (src || '待核') + '）：' + (t || '待核') + (body ? '：' + body : ''))}"><span class="text-[10px] font-mono text-gray-500 font-semibold">玩法</span> ${label}${change ? `<span class="text-[10px] text-gray-500">·${change}</span>` : ''}${body ? `<span class="text-gray-300">：${escH(body)}</span>` : ''}</div>`;
        }
        function briefCell(t) { const note = staleUnscored(t, isRiskToken(t)) ? STALE_UNSCORED : (t.reviewComment || t.aiAnalysis || '—'); const r = t.review; const rev = (r && r.no_review && !String(r.result||'').startsWith('存疑') && !String(r.result||'').startsWith('坐实')) ? `<div class="mt-1 pt-1 border-t border-gray-800/70 text-[10px] font-mono text-gray-500">不复盘·${escH(r.no_review)}</div>` : (r && r.reviewed) ? `<div class="mt-1 pt-1 border-t border-gray-800/70 line-clamp-2 break-words" title="${escH(r.result || '')}"><span class="text-[10px] font-mono ${reviewToneCls(r.result, t.reviewScore)} font-semibold">复评</span> <span class="text-[11px] text-gray-300">${escH(r.result || '')}</span></div>` : (r && r.entered ? `<div class="mt-1 pt-1 border-t border-gray-800/70 text-[10px] font-mono text-gray-500">复评 · 待复评（进区 ${shortDT(r.entered)}）</div>` : `<div class="mt-1 pt-1 border-t border-gray-800/70 text-[10px] font-mono text-gray-600">复评 · 暂无</div>`); return `<div class="line-clamp-2 break-words text-[11px] leading-snug ${t.reviewScore != null && t.reviewScore < 60 ? 'text-rose-300' : 'text-gray-300'}" title="${escH(note)}">${escH(note)}</div>${playLineHtml(t)}${rev}${caDiscussLine(t)}`; }

        function projTypeTxt(p) { const rc = catNorm(p.reviewCategory); return rc !== '未分类' ? rc : (p.type || catNorm(p.category)); }
        function projAiCell(p) { if (p.reviewScore == null) return `<div class="text-[11px] text-gray-500">${decideComputeSkip(p) ? '首评 跳过（' + escH(decideComputeSkip(p)) + '）' : staleUnscored(p, isRiskProject(p)) ? STALE_UNSCORED : ((p.score != null ? '线索分 ' + p.score + ' · 首评 待评分' : '首评 待评分'))}</div>${aiRevLine(p)}`;
            const vCls = p.reviewVerdict === '不碰' ? 'text-rose-300' : (p.reviewVerdict === '可考虑小仓' || p.reviewVerdict === '重点跟踪') ? 'text-emerald-300' : 'text-gray-300';
            const reason = verdictReason(p);
            return `<div class="font-mono font-semibold text-xs leading-none whitespace-nowrap ${scoreCls(p.reviewScore)}"><span class="text-[11px] text-gray-500 font-normal">首评</span> ${p.reviewScore} ${downgradeBadge(p)}</div>${aiRevLine(p)}<div class="text-[11px] text-gray-400 mt-1">${escH(projTypeTxt(p))}</div>${p.reviewVerdict ? `<div class="text-[11px] leading-snug mt-0.5 ${vCls}" title="${escH(p.reviewComment || p.aiAnalysis || '')}">${escH(p.reviewVerdict)}${reason ? '：' + escH(reason) : ''}</div>` : ''}`; }
        function projBriefCell(p) { const note = staleUnscored(p, isRiskProject(p)) ? STALE_UNSCORED : (p.reviewComment || p.aiAnalysis || p.summary || '—'); const r = p.review; const rev = (r && r.no_review && !String(r.result||'').startsWith('存疑') && !String(r.result||'').startsWith('坐实')) ? `<div class="mt-1 pt-1 border-t border-gray-800/70 text-[10px] font-mono text-gray-500">不复盘·${escH(r.no_review)}</div>` : (r && r.reviewed) ? `<div class="mt-1 pt-1 border-t border-gray-800/70 line-clamp-2 break-words" title="${escH(r.result || '')}"><span class="text-[10px] font-mono ${reviewToneCls(r.result, p.reviewScore)} font-semibold">复评</span> <span class="text-[11px] text-gray-300">${escH(r.result || '')}</span></div>` : (r && r.entered ? `<div class="mt-1 pt-1 border-t border-gray-800/70 text-[10px] font-mono text-gray-500">复评 · 待复评（进区 ${shortDT(r.entered)}）</div>` : `<div class="mt-1 pt-1 border-t border-gray-800/70 text-[10px] font-mono text-gray-600">复评 · 暂无</div>`); return `<div class="line-clamp-2 break-words text-[11px] leading-snug ${p.reviewScore != null && p.reviewScore < 60 ? 'text-rose-300' : 'text-gray-300'}" title="${escH(note)}">${escH(note)}</div>${playLineHtml(p)}${rev}${caDiscussLine(p)}${twitterRegisteredLine(p)}`; }
        function projWhaleCell(p) { if (!p.ca) { const lbl = p.projectCaLabel || '未发币（无CA）'; return `<span class="whale-badge px-2 py-0.5 rounded border border-dashed bg-dark-800 ${p.projectCaStatus === 'pending' ? 'text-rose-300 border-rose-500' : 'text-gray-400 border-gray-500'} text-[12px] font-semibold" title="${escH(p.reviewCryptoEvidence || lbl)}"><span class="whale-badge-tier">${escH(lbl)}</span></span>`; }
            return `${whaleBadge(p)}<div class="text-[10px] text-gray-500 mt-1 font-mono" title="${escH(p.ca)}">已发币${p.caSource ? ' · ' + escH(p.caSource) : ''}</div>`; }
        function projAgeCell(p) { const created = p.createdAt ? '创建 ' + p.createdAt.slice(5, 10) : '年龄待核';
            const age = (p.domainAgeDays != null && p.domainAgeDays !== '') ? '域名 ' + p.domainAgeDays + ' 天' : (p.createdBasis ? escH(p.createdBasis) : '');
            return `<div class="font-mono text-xs ${p.createdAt && projFresh(p) ? 'text-emerald-300' : 'text-gray-300'}">${created}</div>${age ? `<div class="font-mono text-[11px] text-gray-400 mt-1">${age}</div>` : ''}${p.stage ? `<div class="text-[11px] text-gray-500 mt-0.5">${escH(p.stage)}${decideState(p) !== p.stage ? ' · ' + escH(decideState(p)) : ''}</div>` : ''}`; }
        function siteQualityLine(x) { const q = x && x.siteQuality; if (!q || !(q.evidence || []).length) return ''; return `<div class="text-gray-400">官网成色${q.score != null ? ' <b class="' + scoreCls(q.score, 10) + '">' + q.score + '</b>/10' : ' · 待核'}：${escH((q.evidence || []).join(' · '))}</div>`; }
        function riskGroupRows(list, limit, rowFn, cols) { if (!list.length) return emptyRow(cols); return list.slice(0, limit).map((x, i) => rowFn(x, i, {risk: true, pinned: isGoodMeme(x) || isSeriousRisk(x)})).join(''); }
        const RISK_CATS = [['observe', '观察等待（未达早期项目标准·可回流）'], ['group', '发币集团'], ['nosite', '无官网'], ['anon', '匿名'], ['unlaunched', '未发币'], ['other', '其他']]; // 观察等待:折叠显最新10
        const riskCatOpen = {};
        function toggleRiskCat(key) { riskCatOpen[key] = !riskCatOpen[key]; renderContent(); }
        function riskCatOf(x, kind) { const d = decideOf(x); return d ? (d.riskCat || 'other') : 'other'; } /* 折叠类主因后端 decide.riskCat（观察等待+五类） */
        function riskCatTable(kind, items) {
            if (!items.length) return '';
            const isT = kind === 'token';
            const rows = items.map(it => (isT ? caRowHtml : projRowHtml)(it.x, it.idx, {risk: true, pinned: isGoodMeme(it.x) || isSeriousRisk(it.x)})).join('');
            return demoTableOpen(isT ? 'ca' : 'project') + rows + '</tbody></table></div>';
        }
        function riskCatSections(rt, rp) {
            const all = [...rt.map(x => ({x, kind: 'token'})), ...rp.map(x => ({x, kind: 'project'}))]
                .sort((a, b) => String(b.x.discoveredTime || b.x.firstSeen || '').localeCompare(String(a.x.discoveredTime || a.x.firstSeen || '')));
            const showAll = roFilterActive('risk');
            const tierOf = it => { const d = decideOf(it.x); return (d && d.riskTier) || '硬伤'; };
            const tierN = t => all.filter(it => tierOf(it) === t).length;
            const tierHead = `<div class="text-xs text-gray-400 mt-2">区内分层（只展示不改分区）：<b class="text-rose-300">硬伤 ${tierN('硬伤')}</b> · <b class="text-amber-300">待核 ${tierN('待核')}</b> · <b class="text-gray-300">观察等待 ${tierN('观察')}</b>（合计 ${all.length} 条；待核=还没查清不等于判死，查清自动重判）</div>`;
            return tierHead + RISK_CATS.map(([key, label]) => {
                const items = all.filter(it => riskCatOf(it.x, it.kind) === key);
                const nT = items.filter(it => it.kind === 'token').length, nP = items.length - nT;
                const open = showAll || !!riskCatOpen[key];
                const vis = (open ? items : items.slice(0, 10)).map((it, i) => ({...it, idx: i}));
                const btn = (!showAll && items.length > 10)
                    ? `<button onclick="toggleRiskCat(${jsArg(key)})" class="er-expand w-full mt-2">${open ? '收起 ▴' : `展开其余 ${items.length - 10} 条 ▾`}</button>` : '';
                return `<h3 class="text-sm font-bold text-gray-300 mt-5 mb-1">${label} <span class="text-xs bg-rose-500/10 text-rose-300 border border-rose-500/30 px-2 py-0.5 rounded-full">${items.length} 条</span> <span class="text-[11px] text-gray-500 font-normal">代币 ${nT} · 项目 ${nP}${showAll ? ' · 筛选中全显' : (open ? '' : ' · 显示最新 ' + Math.min(10, items.length) + ' 条')}</span></h3>`
                    + (items.length ? riskCatTable('token', vis.filter(it => it.kind === 'token')) + riskCatTable('project', vis.filter(it => it.kind === 'project')) + btn
                                    : '<div class="text-xs text-gray-500 mt-1">暂无</div>');
            }).join('');
        }
        function goodMemeCards(rt, rp) { const items = [...rt.filter(x => { const d = decideOf(x); return !!(d && d.labels.goodMemePinned); }).map(x => ({x, kind: 'token'})), ...rp.filter(x => { const d = decideOf(x); return !!(d && d.labels.goodMemePinned); }).map(x => ({x, kind: 'project'}))].sort((a, b) => String(b.x.discoveredTime || b.x.firstSeen || '').localeCompare(String(a.x.discoveredTime || a.x.firstSeen || '')) || ((b.x.memeCraft.score || 0) - (a.x.memeCraft.score || 0)) || (((b.x.reviewScore != null ? b.x.reviewScore : -1)) - ((a.x.reviewScore != null ? a.x.reviewScore : -1)))); if (!items.length) return ''; const card = ({x, kind}) => { const c = x.memeCraft; const gold = c.score >= 9; const web = x.web || x.website || ''; const open = kind === 'token' ? `openTokenDetail(${jsArg(x.id)})` : `openProjectDetail(${jsArg(x.id)})`; return `<div onclick="${open}" class="er-meme-card ${gold ? 'bg-amber-400/10 border-amber-400/50 hover:border-amber-300 hover:bg-amber-400/15' : 'bg-dark-800 border-gray-700 hover:border-gray-500'} border rounded-lg px-3 py-2 cursor-pointer transition-colors"><div class="flex items-center gap-1.5 flex-nowrap overflow-hidden whitespace-nowrap"><span class="font-bold truncate ${gold ? 'text-amber-100' : 'text-white'} text-sm" title="${escH(symName(x))}">⭐ ${escH(symName(x))}</span>${x.chain ? `<span class="font-mono bg-dark-700 text-gray-300 px-1.5 py-0.5 rounded text-[10px]">${escH(x.chain)}</span>` : ''}${whaleBadge(x)}${aiDualInline(x)}${axBadge(x)}${web ? `<a href="${safeHref(web)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" class="text-[11px] ${gold ? 'text-amber-100 hover:text-white' : 'text-gray-300 hover:text-white'} underline underline-offset-2 whitespace-nowrap">官网 ${escH(web.replace(/^https?:\/\//, '').split('/')[0])}</a>` : '' }</div><div class="flex items-center justify-between gap-2 mt-1 flex-nowrap overflow-hidden whitespace-nowrap"><span class="truncate text-[10px] ${gold ? 'text-amber-200/70' : 'text-gray-400'} leading-snug">${escH(memeEvidenceShort(c.evidence))}</span><span class="shrink-0 text-[10px] text-gray-500 font-mono whitespace-nowrap">${discussLatestQual(x) != null ? '讨论真' + discussLatestQual(x) + '人 · ' : '讨论待查 · '}${x.ageH !== '' && x.ageH != null ? '池龄 ' + x.ageH + 'h · ' : ''}${shortDT(x.discoveredTime || x.firstSeen || '')}${kind === 'token' ? (gmgnLink(x) ? ` <a href="${safeHref(gmgnLink(x))}" target="_blank" rel="noopener" onclick="event.stopPropagation()" class="text-gray-400 hover:text-white underline underline-offset-2">GMGN ↗</a>` : ' GMGN：公链未知') : ''} <span class="px-1.5 py-0.5 rounded-full ${gold ? 'bg-amber-400/25 text-amber-100 border-amber-300/60' : 'bg-dark-700 text-gray-300 border-gray-600'} border text-[10px] font-bold">做工 <b class="${scoreCls(c.score, 10)}">${c.score}</b>/10</span></span></div></div>`; }; const head = items.slice(0, 9), rest = items.slice(9); return `<div class="border border-amber-400/40 bg-amber-500/5 rounded-2xl p-4 mt-3"><h3 class="text-sm font-bold text-amber-200">⭐ 优质迷因币（做工认真）共 ${items.length} 条</h3><p class="text-[11px] text-amber-200/60 mt-1">做工 ≥6 · 池龄已知且 ≤72h · 讨论真人≥5 · 有大/中/小庄或聪明钱净买才置顶（无匹配无聪明钱不置顶，价格起不来）· 仍在高风险区，只置顶观察，不进精选 · 最新在前</p><div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2 mt-2">${head.map(card).join('')}</div>${rest.length ? `<button data-more="展开其余 ${rest.length} 条 ▾" data-less="收起 ▴" onclick="const m=this.nextElementSibling;m.classList.toggle('hidden');this.textContent=m.classList.contains('hidden')?this.dataset.more:this.dataset.less" class="er-expand w-full mt-3">展开其余 ${rest.length} 条 ▾</button><div class="hidden"><div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2 mt-2">${rest.map(card).join('')}</div></div>` : ''}</div>`; }
        function projFresh(p) { const d = decideOf(p); return !!(d && d.labels.projFresh); }
        function baseTokens() { return tokensData.filter(t => !killedHidden(t) && (!decideArchived(t) || inWatchlist("token", t.id))); } // 7天清除:收藏豁免
        function baseProjects() { return projectsData.filter(p => !killedHidden(p) && (!decideArchived(p) || inWatchlist("project", p.id))); }
        function hasSite(x) { return !!(((x.website || x.web || '') + '').trim()); }
        function backendZone(x) { const d = decideOf(x); return d ? d.zone : null; }
        function tokenZone(t) { if (t.manualOld) return 'old'; if (t.manualRisk) return 'risk'; const d = decideOf(t); if (!d) return 'pending'; if (t.manualKeep && !t.manualRisk) return d.isOld ? 'old' : (d.isMeme ? 'meme' : 'early'); return d.zone; }
        function projectZone(p) { if (p.manualOld) return 'old'; if (p.manualRisk) return 'risk'; const d = decideOf(p); if (!d) return 'pending'; if (p.manualKeep && !p.manualRisk) return d.isOld ? 'old' : (d.isMeme ? 'meme' : 'early'); return d.zone; }
        function libraryOf(kind, x) { if (x.manualOld) return 'old'; if (x.manualRisk) return 'risk'; const d = decideOf(x); if (d && d.library) return d.library; const z = kind === 'token' ? tokenZone(x) : projectZone(x); if (z !== 'early') return z; if (x.projectCaStatus === 'mainnet_no_ca' || x.xkitCaStatus === 'mainnet_no_ca') return 'risk'; if (kind === 'project' && !(x.web || x.website)) return 'risk'; /* 必须有官网门2026-12-24,后端decide.library为准此为缺失兜底 */ return (kind === 'token' || ((x.ca || (x.contractAddresses || []).length) && x.projectCaStatus !== 'pending' && x.xkitCaStatus !== 'pending')) ? 'early_ca' : 'early_project'; }
        function freshTokens() { return baseTokens().filter(t => officialVerified(t) && tokenZone(t) === 'early'); }
        function earlyCaProjects() { return baseProjects().filter(p => officialVerified(p) && projectZone(p) === 'early' && libraryOf('project', p) === 'early_ca'); }
        function memeTokens() { return baseTokens().filter(t => officialVerified(t) && tokenZone(t) === 'meme'); }
        function memeProjects() { return baseProjects().filter(p => officialVerified(p) && projectZone(p) === 'meme'); }
        function oldTokens() { return baseTokens().filter(t => officialVerified(t) && tokenZone(t) === 'old'); }
        function officialVerified(p) { const om = (p && p.officialMonitor) || {}; const cr = (p && p.cred) || {}; const v = cr.verify || {}; return om.identityStatus === '已验真' || !!cr.x_verified || !!cr.identity_verified || !!v.identity_verified || v.status === 'verified' || v.status === 'verified_reg_pending' || !!(p && p.twitter_registered_verified) || (p && p.xver === 1); } // 无验真不显示全库统一2026-12-27
        function freshProjects() { return baseProjects().filter(p => libraryOf('project', p) === 'early_project' && officialVerified(p)); } // 2026-12-27待核不显示
        function oldProjects() { return baseProjects().filter(p => officialVerified(p) && projectZone(p) === 'old'); }
        function riskReasons(t) { const d = decideOf(t); const br = d ? d.reasons.slice() : ['判定待核']; if (t.manualRisk && !br.includes('手动移入')) br.unshift('手动移入'); return br; }
        function xLabelBadges(t) { const b = []; const rn = parseInt(t.xRename); if (!isNaN(rn) && rn > 2) b.push('<span class="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/30 text-[10px]" title="推特账号改名次数（GMGN），只标签观察、阈值待定">推特改名' + rn + '次</span>'); const xf = parseInt(t.xctc); if (!isNaN(xf) && xf >= 3) b.push('<span class="px-1.5 py-0.5 rounded bg-dark-700 text-gray-300 border border-gray-600 text-[10px]" title="同一推特被多少个币挂过（GMGN 全库计数），≥3 进高风险">同推特被挂' + xf + '币</span>'); return b.length ? '<div class="mt-1 flex flex-wrap gap-1">' + b.join('') + '</div>' : ''; }
        function isRiskToken(t) { return tokenZone(t) === 'risk'; }
        function riskTokens() { return baseTokens().filter(t => officialVerified(t) && isRiskToken(t)); }
        function projectRiskReasons(p) { const d = decideOf(p); const br = d ? d.reasons.slice() : ['判定待核']; if (p.manualRisk && !br.includes('手动移入')) br.unshift('手动移入'); return br; }
        function isRiskProject(p) { return projectZone(p) === 'risk'; }
        function riskProjects() { return baseProjects().filter(p => officialVerified(p) && isRiskProject(p) && libraryOf('project', p) !== 'early_project'); } // 未发币全集归早期项目库分层,不在高风险页重复
        function pendingTokens() { return baseTokens().filter(t => officialVerified(t) && tokenZone(t) === 'pending'); }
        function pendingProjects() { return baseProjects().filter(p => officialVerified(p) && projectZone(p) === 'pending'); }
        function visibleTokens() {
            const ageOk = (t) => {
                if (filters.age === 'all') return true;
                const ah = parseFloat(t.ageH);
                if (filters.age === 'unknown') return t.ageH === '' || t.ageH == null || isNaN(ah);
                if (isNaN(ah)) return false;
                if (filters.age === 'le72') return ah <= 72;
                return ah > 72;
            };
            let arr = tokensData.filter(t => officialVerified(t) && !killedHidden(t) && (!decideArchived(t) || inWatchlist("token", t.id)) &&
                (filters.chain === 'all' || chainKey(t.chain) === filters.chain) && matchQuery(t) && ageOk(t)
            );
            if (filters.sort === 'liq') arr.sort((a, b) => money(b.liquidity) - money(a.liquidity));
            else if (filters.sort === 'chg') arr.sort((a, b) => parseFloat(b.chgSinceFind) - parseFloat(a.chgSinceFind));
            else if (filters.sort === 'time') arr.sort((a, b) => String(b.discoveredTime || '').localeCompare(String(a.discoveredTime || '')));
            else arr = sortBySerious(arr);
            return arr;
        }
        let expandedSrc = {};
        let nearMissExpanded = false;
        let rescuedSet = new Set();
        try { rescuedSet = new Set(JSON.parse(localStorage.getItem('er_rescued_v1') || '[]')); } catch (e) {}
        function toggleRescue(id) {
            if (rescuedSet.has(id)) rescuedSet.delete(id); else rescuedSet.add(id);
            try { localStorage.setItem('er_rescued_v1', JSON.stringify([...rescuedSet])); } catch (e) {}
            renderContent();
        }
        function killedHidden(x) { return false; } // 2026-12-10 Ava 取消判死：不再隐藏任何条目
        function toggleSrcGroup(key) { expandedSrc[key] = !expandedSrc[key]; renderContent(); }
        const SRC_ORDER = ['GMGN热搜', 'GMGN热门', 'GMGN热搜+热门', '聪明钱集中', 'X List', 'TG群', 'Grok雷达', '手工录入'];
        function isGhSerious(p) { return p && p.lineRef === 'github' && seriousScore(p) != null && seriousScore(p) >= 75; } // GitHub优质浮出(2026-12-12减法)
        function srcRank(k) { if (String(k || '').startsWith('GitHub优质')) return 3.5; const i = SRC_ORDER.indexOf(k); if (i >= 0) return i; return /github/i.test(k || '') ? 99 : 50; }
        function groupedDisplay(list, keyOf, prefix) {
            const gm = {}; const order = [];
            list.forEach(x => { const k = keyOf(x); if (!gm[k]) { gm[k] = []; order.push(k); } gm[k].push(x); });
            const out = []; let idx = 0;
            const ord = order.slice().sort((a, b) => srcRank(a) - srcRank(b));
            ord.forEach(nm => { const items = gm[nm]; const exp = !!expandedSrc[prefix + nm];
                out.push({ type: 'head', name: nm, total: items.length, exp, prefix });
                (exp ? items : items.slice(0, 15)).forEach(x => out.push({ type: 'row', item: x, index: idx++ })); });
            return out;
        }
        function srcHeadRow(h, cols) {
            return `<tr class="bg-dark-800 border-y border-gray-700"><td colspan="${cols}" class="py-2.5 px-4"><div class="flex items-center gap-3"><span class="text-xs font-bold text-white"><i class="fa-solid fa-layer-group text-gray-300 mr-1.5"></i>${escH(h.name)}<span class="text-gray-500 font-mono ml-2 font-normal">共 ${h.total} 条</span></span>${h.total > 15 ? `<button onclick="event.stopPropagation(); toggleSrcGroup(${jsArg(h.prefix + h.name)})" class="er-expand er-expand-sm">${h.exp ? '收起 ▴' : '展开其余 ' + (h.total - 15) + ' 条 ▾'}</button>` : ''}</div></td></tr>`;
        }
        function stateBadge(s) {
            const cls = { '观察': 'bg-gray-500/15 text-gray-300 border-gray-500/30', '达标': 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30', '精选': 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30' };
            const label = { '观察': '观察中', '达标': '已达标', '精选': '已精选' };
            return `<span class="px-1.5 py-0.5 rounded text-[10px] font-medium border ${cls[s] || cls['观察']}">${label[s] || '观察中'}</span>`;
        }
        function starIcon(kind, id) {
            const on = inWatchlist(kind, id);
            return `<button onclick="event.stopPropagation(); toggleWatch(${jsArg(kind)},${jsArg(id)})" title="${on ? '取消关注' : '加入关注'}" class="shrink-0 text-xs ${on ? 'text-gray-100' : 'text-gray-600 hover:text-gray-300'}"><i class="fa-${on ? 'solid' : 'regular'} fa-star"></i></button>`;
        }
        function chainKey(c) { c = String(c || '').trim(); if (!c || c === '—') return ''; const l = c.toLowerCase();
            if (l.includes('solana')) return 'Solana'; if (l === 'bsc' || l.includes('bnb')) return 'BSC';
            if (l.includes('base')) return 'Base'; if (l === 'eth' || l.includes('ethereum')) return 'ETH';
            if (l.includes('robinhood')) return 'Robinhood'; if (l === 'xlayer' || l.includes('x layer')) return 'X Layer';
            if (l === 'btc' || l.includes('bitcoin')) return 'BTC'; if (l === 'evm') return 'EVM';
            return c.length <= 12 ? c : '其他'; }
        function chainSelectHtml(list) { const cnt = {}; (list || []).forEach(x => { const k = chainKey(x.chain); if (k) cnt[k] = (cnt[k] || 0) + 1; });
            const keys = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a] || a.localeCompare(b));
            if (filters.chain !== 'all' && !keys.includes(filters.chain)) keys.push(filters.chain);
            return `<select onchange="filters.chain=this.value;renderContent()" class="bg-dark-800 border border-gray-700 rounded-lg px-2 py-1.5 text-gray-300 text-xs focus:outline-none"><option value="all" ${filters.chain === 'all' ? 'selected' : ''}>全部链</option>${keys.map(k => `<option value="${escH(k)}" ${filters.chain === k ? 'selected' : ''}>${escH(k)}</option>`).join('')}</select>` + (filters.chain !== 'all' ? `<button onclick="_erClearAllFilters()" class="px-2 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs whitespace-nowrap" title="左侧徽章是总数，列表只显筛选后">已筛选 ${escH(filters.chain)} · 清除</button>` : ''); }
        function premiumClassBadge(x) { const _d = decideOf(x); const c = _d ? _d.premium.class : ''; if (!c) return ''; const cls = { '平台币': 'bg-indigo-600/25 text-gray-100 border-indigo-500/50', '基建': 'bg-emerald-500/10 text-emerald-300 border-emerald-500/40', 'meme': 'bg-dark-700 text-gray-200 border-gray-500/60' }[c] || 'bg-gray-500/15 text-gray-300 border-gray-500/30'; return `<span class="px-1.5 py-0.5 rounded border text-[10px] font-bold ${cls}" title="精选类别（2026-12-14三类口径）：平台币AI≥55+收入+成熟/基建AI≥60已发币/迷因币AI≥60+资金确认">${escH(c === 'meme' ? '迷因币' : c)}</span>`; }
        function pushHtmlOf(x) { if (x.pushPremium) return `<div class="text-[11px] text-emerald-300">精选已推 <span class="text-[10px] text-gray-500 font-mono">${shortDT(x.pushPremium)}</span></div>`;
            if (x.pushEarly && x.pushEarly !== 'seeded') return `<div class="text-[11px] text-emerald-300">早期群已推 <span class="text-[10px] text-gray-500 font-mono">${shortDT(x.pushEarly)}</span></div>`; return ''; }
        function poolAgeTxt(t) { const a = parseFloat(t.ageH); if (t.ageH === '' || t.ageH == null || isNaN(a)) return '池龄未知';
            return '池龄 ' + (a < 1 ? Math.max(1, Math.round(a * 60)) + 'm' : a < 48 ? (Math.round(a * 10) / 10) + 'h' : Math.round(a / 24) + '天'); }
        function fundCellHtml(t) { const has = v => v != null && String(v).trim() !== '' && String(v).trim() !== '—'; const rows = [];
            if (has(t.mcap)) rows.push(`<div class="font-mono text-xs text-white">市值 ${t.mcap}${has(t.chgSinceFind) && !isNaN(parseFloat(t.chgSinceFind)) ? ` <span class="text-[10px] ${parseFloat(t.chgSinceFind) >= 0 ? 'text-emerald-300' : 'text-rose-300'}">${parseFloat(t.chgSinceFind) >= 0 ? '+' : ''}${t.chgSinceFind}%</span>` : ''}</div>`);
            if (has(t.liquidity) && money(t.liquidity) > 0) rows.push(`<div class="font-mono text-[11px] text-gray-400 mt-0.5">池 ${t.liquidity} · ${depthDisplay(t)}</div>`);
            if (has(t.top10Holders)) { const hd = parseFloat(String(t.holders)) || 0, cum = parseFloat(String(t.holdersCum)) || 0, ratio = (hd && cum) ? Math.round(hd / cum * 100) : null;
                rows.push(`<div class="font-mono text-[11px] ${concClass(t)} mt-0.5">前10 ${t.top10Holders}${has(t.holders) ? ` · 持币 ${t.holders}${has(t.holdersCum) ? '/' + t.holdersCum : ''}${ratio !== null ? ' ' + ratio + '%' : ''}` : ''}</div>`); }
            const devN = parseInt(t.dev), funder = (t.funder || '').trim(), parts = [];
            if (funder) parts.push(funder.includes('集团') ? `<span class="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/30">${escH(funder)}</span>` : `<span class="${funder === '独立' ? 'text-emerald-300' : 'text-gray-300'}">金主 ${escH(funder)}</span>`);
            if (!isNaN(devN) && devN > 0) parts.push(`<span class="${devN >= 3 ? 'text-rose-300' : 'text-emerald-300'}">发币 ${devN}${devN >= 3 ? '·惯犯' : devN === 1 ? '·首发' : ''}</span>`);
            if (parts.length) rows.push(`<div class="text-[11px] font-mono mt-0.5">${parts.join(' · ')}</div>`);
            return rows.length ? rows.join('') : '<span class="text-gray-600 text-xs">—</span>'; }
        function firstJudgeTxt(t) {
            const chks = t.checks || [];
            if (!chks.length) { if (t.verdict === 'block') return '首判未达标'; if (t.verdict === 'pass') return '首判达标'; const _d = decideOf(t); return (_d && _d.labels && _d.labels.firstJudge) || '首判未判'; }
            const realPass = chks.filter(c => c.ok && !c.unknown).length;
            const unk = chks.filter(c => c.unknown).length;
            const fail = chks.filter(c => !c.ok).length;
            return '真过' + realPass + '·未知' + unk + '·未过' + fail;
        }
        function tokenScoreHtml(t) { const fail = (t.checks || []).filter(c => !c.ok).length;
            const ai = t.reviewScore != null
                ? `<div class="font-mono font-bold text-lg whitespace-nowrap ${scoreCls(t.reviewScore)}"><span class="text-[11px] text-gray-500 font-normal">首评</span> ${t.reviewScore}</div>${aiRevLine(t)}<div class="text-[10px] text-gray-500">${escH(t.reviewVerdict || '')}${t.reviewCategory ? ' · ' + escH(t.reviewCategory) : ''}</div>${t.reviewAuthenticity != null ? `<div class="text-[10px] text-gray-500 mt-0.5">${subScore('真实', t.reviewAuthenticity)} · ${subScore('资金', t.reviewCapital)} · ${subScore('新鲜', t.reviewFreshness)}</div>` : (t.reviewSafety != null || t.reviewOpportunity != null ? `<div class="text-[10px] text-gray-500 mt-0.5">${subScore('安全', t.reviewSafety)} / ${subScore('机会', t.reviewOpportunity)}</div>` : '')}`
                : `<div class="text-[11px] text-gray-500">${staleUnscored(t, isRiskToken(t)) ? STALE_UNSCORED : ('首评 待评分')}</div>${aiRevLine(t)}`;
            const first = `<div class="text-[10px] text-gray-500 font-mono mt-1" title="首判逐项：真通过=查实通过，未知=查不到放行不算真过，未过=明确不通过">首判 <span class="font-bold ${t.verdict === 'block' ? 'text-rose-300' : t.verdict === 'pass' && !fail ? 'text-emerald-300' : fail ? 'text-gray-300' : 'text-orange-300'}">${firstJudgeTxt(t)}</span></div>`;
            return ai + first + ((t.linesSeen || []).length >= 2 ? '<div class="mt-1 text-[10px] text-emerald-300">双线发现</div>' : ''); }
        function projScoreHtml(p) { if (p.reviewScore != null) return `<div class="font-mono font-bold text-lg whitespace-nowrap ${scoreCls(p.reviewScore)}"><span class="text-[11px] text-gray-500 font-normal">首评</span> ${p.reviewScore}</div>${aiRevLine(p)}<div class="text-[10px] text-gray-500">${escH(p.reviewVerdict || '')}${p.reviewCategory ? ' · ' + escH(p.reviewCategory) : ''}</div>${p.reviewAuthenticity != null ? `<div class="text-[10px] text-gray-500 mt-0.5">${subScore('真实', p.reviewAuthenticity)} · ${subScore('进展', p.reviewCapital)} · ${subScore('新鲜', p.reviewFreshness)}</div>` : (p.reviewSafety != null || p.reviewOpportunity != null ? `<div class="text-[10px] text-gray-500 mt-0.5">${subScore('安全', p.reviewSafety)} / ${subScore('机会', p.reviewOpportunity)}</div>` : '')}`;
            return `<div class="text-[11px] text-gray-500">${staleUnscored(p, isRiskProject(p)) ? STALE_UNSCORED : ((p.score != null ? '线索分 ' + p.score + ' · 首评 待评分' : '首评 待评分'))}</div>${aiRevLine(p)}`; }
        function emptyRow(cols, msg) {
            return `<tr><td colspan="${cols}" class="er-empty-cell">${msg || '暂无条目'}</td></tr>`;
        }
        function concClass(t) {
            const pct = parseFloat(String(t.top10Holders)) || 0;
            return pct >= 40 ? 'text-rose-300' : pct >= 30 ? 'text-gray-300' : 'text-emerald-300';
        }

        function mergedUniverse() {
            const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]/g, '');
            const pByKey = {};
            projectsData.forEach(p => { [norm(p.symbol), norm(p.name)].forEach(k => { if (k) pByKey[k] = p; }); });
            const tKeys = {};
            tokensData.forEach(t => { if (killedHidden(t)) return; const k = norm(t.symbol) || norm(t.name); if (k) tKeys[k] = true; });
            const out = [];
            tokensData.forEach(t => {
                if (killedHidden(t)) return;
                const k = norm(t.symbol) || norm(t.name);
                const p = pByKey[k]; // 同名项目已发币 → 合并为一条，状态取 CA 侧
                out.push({
                    kind: 'token', xver: officialVerified(t) ? 1 : 0, id: t.id, name: t.name, fullName: t.name, symbol: t.symbol, chain: t.chain, chainRaw: t.chainRaw || '', gmgnChain: t.gmgnChain || '',
                    lineRef: t.lineRef || '', stage: '', state: decideState(t), serious: t.serious || null, premiumClass: (decideOf(t) ? decideOf(t).premium.class : ''),
                    src: t.src, sources: t.src, time: t.discoveredTime, category: t.category, ageH: t.ageH,
                    ca: t.ca, caFull: t.caFull, contractAddresses: t.caFull ? [t.caFull] : [], kw: p ? p.kw : null, web: t.web,
                    status: '已发币 · 可交易', statusCls: 'bg-dark-700 text-gray-300 border-gray-700',
                    light: riskLight(t),
                    mcap: t.mcap, chg: t.chgSinceFind,
                    verdict: t.verdict || '',
                    reviewScore: t.reviewScore, review: t.review, score: t.reviewScore != null ? t.reviewScore : t.score, safety: t.reviewSafety, opportunity: t.reviewOpportunity, authenticity: t.reviewAuthenticity, capital: t.reviewCapital, freshness: t.reviewFreshness, scoreNote: t.reviewScore != null ? 'AI 评分 · ' + (t.reviewCategory || '') + ' · ' + (t.reviewVerdict || '') : ('首判 ' + firstJudgeTxt(t)), scoreMax: 100,
                    summary: t.summary, ai: staleUnscored(t, isRiskToken(t)) ? STALE_UNSCORED : (t.reviewComment || t.aiAnalysis), mergedFrom: p ? '早期项目库建档后发币' : '', sameCaPeers: t.sameCaPeers || [], sameCaPushHold: t.sameCaPushHold || ''
                });
            });
            projectsData.forEach(p => {
                if (killedHidden(p)) return;
                const keys = [norm(p.symbol), norm(p.name)].filter(Boolean);
                if (keys.some(k => tKeys[k])) return; // 同实体单条（2026-12-21 Ava绝不双条），CA条目代表
                out.push({
                    kind: 'project', xver: officialVerified(p) ? 1 : 0, id: p.id, name: p.displayName || p.name, fullName: p.name, displayName: p.displayName, symbol: p.symbol, chain: p.chain,
                    lineRef: p.lineRef || '', stage: p.stage || '', state: decideState(p), serious: p.serious || null, premiumClass: (decideOf(p) ? decideOf(p).premium.class : ''),
                    src: p.sources, sources: p.sources, time: p.firstSeen, category: p.category, createdAt: p.createdAt,
                    ca: p.ca || (p.contractAddresses || [])[0] || null, caFull: p.ca || (p.contractAddresses || [])[0] || null, contractAddresses: p.contractAddresses || (p.ca ? [p.ca] : []), programIds: p.programIds || [], kw: p.kw, web: p.website,
                    status: (p.ca ? '已发币 · 早期CA库' : p.projectCaStatus === 'mainnet_no_ca' ? '已上线主网币·无合约CA' : '未发币 · ' + (p.stage || '观察')), statusCls: 'bg-dark-700 text-gray-400 border-gray-700',
                    light: null,
                    mcap: '—', chg: null,
                    reviewScore: p.reviewScore, review: p.review, score: p.reviewScore != null ? p.reviewScore : p.score, safety: p.reviewSafety, opportunity: p.reviewOpportunity, authenticity: p.reviewAuthenticity, capital: p.reviewCapital, freshness: p.reviewFreshness, scoreNote: p.reviewScore != null ? 'AI 评分 · ' + (p.reviewCategory || '') + ' · ' + (p.reviewVerdict || '') : (staleUnscored(p, isRiskProject(p)) ? STALE_UNSCORED : '线索分 /100（待 AI 评分）'), scoreMax: 100,
                    summary: p.summary, ai: staleUnscored(p, isRiskProject(p)) ? STALE_UNSCORED : (p.reviewComment || p.aiAnalysis), mergedFrom: '', sourceUrl: p.sourceUrl || '', sameCaPeers: p.sameCaPeers || [], sameCaPushHold: p.sameCaPushHold || ''
                });
            });
            out.sort((a, b) => String(b.time).localeCompare(String(a.time)));
            return out;
        }
        let _erSearchText = null;
        function _erSearchReady() { const m = _erMeta(); return _erLiteReady() && (!m || !m.shards || ((!m.shards.search || !!_erShardState.loaded.search) && (!m.shards.xkit || !!_erShardState.loaded.xkit))); } // xkit含关键词老项目(projects)，搜索覆盖不占关键词层(2026-12-24 Ava)；全量帖all已拆xkitall分片，搜索不下大包(2026-12-27)
        function _erEnsureSearchShard() {
            if (_erSearchReady()) return Promise.resolve(true);
            return Promise.all([_erEnsureLite(), _erLoadShard('search'), _erLoadShard('xkit')]).then(function () { if (filters.q) renderContent(); return true; })
                .catch(function () { if (filters.q) renderContent(); return false; });
        }
        function searchUniverse() {
            const out = [];
            const mainCas = new Set();
            const liteObjs = _erLite().map(a => _erLiteObj(a));
            liteObjs.forEach(o => { if ((o.kind === 'token' || o.kind === 'project') && o.caFull) mainCas.add(String(o.caFull).toLowerCase()); });
            liteObjs.forEach(o => {
                o.searchText = (_erSearchText && _erSearchText[o.kind + ':' + o.id]) || '';
                if (o.kind === 'token' || o.kind === 'project') {
                    if (!_erLiteBase(o)) return;
                    o.zone = _erLiteEffZone(o);
                    if (manualRiskMap[o.kind + ':' + o.id] || manualOldMap[o.kind + ':' + o.id]) o.state = '观察';
                    out.push(o);
                } else if (o.kind === 'grok') {
                    if (o.caFull && mainCas.has(String(o.caFull).toLowerCase())) return; // 主库条目代表，不重复列
                    o.pageLabel = 'Grok雷达'; o.pageTab = 'grok'; o.summary = o.category || '';
                    out.push(o);
                } else if (o.kind === 'mobai') {
                    o.pageLabel = '机器人信号'; o.pageTab = 'mobai'; o.summary = o.category || '';
                    out.push(o);
                }
            });
            const cd = (typeof chainDeployData !== 'undefined' && chainDeployData) ? chainDeployData : {};
            const cdItems = (cd.projects && cd.projects.length) ? cd.projects : (cd.events || []);
            cdItems.forEach(e => {
                const pids = e.program_ids || (e.program_id ? [e.program_id] : []);
                out.push({ kind: 'chain', id: 'chain:' + (pids[0] || e.key || ''), name: e.name || pids[0] || '', fullName: e.name || pids[0] || '', symbol: '', chain: 'Solana', ca: pids[0] || null, caFull: pids[0] || null, contractAddresses: pids, program_id: pids[0] || '', programIds: pids, repo_url: e.repo_url || '', web: e.website || '', website: e.website || '', xUrl: e.twitter || '', upgrade_authority: e.upgrade_authority || '', src: '链上部署', sources: '链上部署', time: e.latest_seen_at || e.seen_at || '', summary: (e.chainConclusion || e.shadow_grade || ''), reviewScore: e.reviewScore != null ? e.reviewScore : null, whale: e.whale || null, whaleWhy: e.whaleWhy || '', pageLabel: '链上部署', pageTab: 'chaindeploy', discussAuthors: (e.discussAuthors != null ? e.discussAuthors : null), ax: e.ax || '' });
            });
            const _xk = (typeof xkitLibrary !== 'undefined' && xkitLibrary) ? xkitLibrary : null;
            ((_xk && _xk.projects) || []).filter(p => p.zoneLabel === '老项目区' && !p.boardId).forEach(p => {
                out.push({ kind: 'xkitold', id: 'xkitold:' + (p.id || p.website || p.name), name: p.name || '', fullName: p.name || '', symbol: '', chain: p.chain || '', ca: p.ca || null, caFull: p.ca || null, web: p.website || '', website: p.website || '', xUrl: p.officialHandle ? 'https://x.com/' + p.officialHandle : '', xHandle: p.officialHandle || p.posterHandle || '', src: 'xkit关键词', sources: 'xkit关键词', time: p.first_seen_at || p.post_date || '', summary: p.intro || p.summary_zh || p.summary || '', reviewScore: null, pageLabel: '老项目·关键词', pageTab: 'xkitall', discussAuthors: null, searchText: [p.name, p.website, p.officialHandle, p.posterHandle, p.oldReason, (p.kw || []).join(' ')].filter(Boolean).join(' ') });
            });
            out.sort((a, b) => String(b.time || '').localeCompare(String(a.time || '')));
            return out;
        }
        function gotoSearchPage(tab) { if (tab === 'xkitall') { xkitLibView = 'all'; switchTab('xkitlib'); return; } switchTab(tab); }
        function inLedger(e) {
            return e.state === '精选';
        }
        function visibleUniverse() {
            let arr = mergedUniverse().filter(e =>
                e.xver === 1 && inLedger(e) &&
                (filters.chain === 'all' || chainKey(e.chain) === filters.chain) &&
                (filters.uniType === 'all' || e.kind === filters.uniType) &&
                (filters.premiumClass === 'all' || e.premiumClass === filters.premiumClass) &&
                matchQuery(e)
            );
            if (filters.sort === 'score') arr.sort((a, b) => (b.score != null ? b.score : -1) - (a.score != null ? a.score : -1));
            else if (filters.sort === 'time') arr.sort((a, b) => String(b.time || '').localeCompare(String(a.time || '')));
            else arr = sortBySerious(arr);
            return arr;
        }
        function t2liqText(id) {
            const t = tokensData.find(x => x.id === id);
            if (!t) return '—';
            return '池 ' + t.liquidity + ' · ' + depthDisplay(t);
        }

        let projectsData = window.projectsData || [];

        let mobaiData = window.mobaiData || [];
        let xkitLibrary = window.xkitLibrary || null;
        let xkitAllPosts = null; // 全量帖独立分片board_xkitall，点全量帖才下(2026-12-27)
        let mobaiSiteWatch = (typeof window !== 'undefined' && window.mobaiSiteWatch) || { watching: 0, names: [], updated: null }; // 官网变更盯守状态
        let grokData = window.grokData || null;
        let chainDeployData = window.chainDeployData || null;
        let opsData = window.opsData || null;
        let mobaiFilter = 'all';
        let tokensData = window.tokensData || [];

        let unifiedKeywords = (window.sourcesLive && window.sourcesLive.keywords) || [];
        let unifiedKeywordsMid = (window.sourcesLive && window.sourcesLive.keywordsMid) || [];

        let manualRiskMap = loadJSON('er_manual_risk_v1', {});
        let manualOldMap = loadJSON('er_manual_old_v1', {}); // 手动移老项目（2026-12-14 Ava）
        (function migrateLegacyHidden() {
            const legacy = loadJSON('er_hidden_v1', {});
            if (!legacy || !Object.keys(legacy).length) return;
            Object.keys(legacy).forEach(k => { if (!manualRiskMap[k]) manualRiskMap[k] = legacy[k]; });
            saveJSON('er_manual_risk_v1', manualRiskMap);
            try { localStorage.removeItem('er_hidden_v1'); } catch (e) {}
        })();
        function applyManualRisk() {
            tokensData.forEach(t => { if (manualOldMap['token:' + t.id]) { t.manualOld = true; if (t.state === '精选') t.state = '观察'; } else if (manualRiskMap['token:' + t.id]) { t.manualRisk = true; if (t.state === '精选') t.state = '观察'; } });
            projectsData.forEach(p => { if (manualOldMap['project:' + p.id]) { p.manualOld = true; if (p.state === '精选') p.state = '观察'; } else if (manualRiskMap['project:' + p.id]) { p.manualRisk = true; if (p.state === '精选') p.state = '观察'; } });
        }
        function clearManualZone(kind, id, except) {
            const key = kind + ':' + id;
            if (except !== 'risk') delete manualRiskMap[key];
            if (except !== 'old') delete manualOldMap[key];
            if (except !== 'keep' && typeof manualKeepMap !== 'undefined') delete manualKeepMap[key];
            saveJSON('er_manual_risk_v1', manualRiskMap); saveJSON('er_manual_old_v1', manualOldMap);
            if (typeof manualKeepMap !== 'undefined') saveJSON('er_manual_keep_v1', manualKeepMap);
        }
        function moveCurrentItemToRisk() {
            if (!currentSelectedItem || !currentKind) return;
            const it = currentSelectedItem, kind = currentKind;
            clearManualZone(kind, it.id, 'risk'); manualRiskMap[kind + ':' + it.id] = { name: symName(it) || it.id, at: mmdd_hhmm(new Date()), prevState: it.state || '' };
            saveJSON('er_manual_risk_v1', manualRiskMap);
            it.manualRisk = true; it.manualOld = false; it.manualKeep = false;
            if (it.state === '精选') it.state = '观察';
            closeDrawer();
            renderContent();
            updateNavBadges();
            toast('已移到高风险，在左侧「高风险」里查看；可在系统设置移回');
        }
        function restoreFromRisk(key) {
            const _prev = (manualRiskMap[key] || {}).prevState;
            delete manualRiskMap[key];
            saveJSON('er_manual_risk_v1', manualRiskMap);
            const kp = key.split(':'); const kKind = kp[0]; const kId = kp.slice(1).join(':');
            if (kKind === 'token') { const t = tokensData.find(x => x.id === kId); if (t) { t.manualRisk = false; if (_prev) t.state = _prev; } }
            if (kKind === 'project') { const p = projectsData.find(x => x.id === kId); if (p) { p.manualRisk = false; if (_prev) p.state = _prev; } }
            try { localStorage.removeItem('er_detail'); } catch (e) {}
            closeDrawer(); renderContent(); updateNavBadges(); toast('已移回原库');
        }
        function moveCurrentItemToOld() {
            if (!currentSelectedItem || !currentKind) return;
            const it = currentSelectedItem, kind = currentKind;
            clearManualZone(kind, it.id, 'old');
            manualOldMap[kind + ':' + it.id] = { name: symName(it) || it.id, at: mmdd_hhmm(new Date()), prevState: it.state || '' };
            saveJSON('er_manual_old_v1', manualOldMap);
            it.manualOld = true; it.manualRisk = false; it.manualKeep = false;
            if (it.state === '精选') it.state = '观察';
            closeDrawer(); renderContent(); updateNavBadges();
            toast('已移到老项目，在左侧「老项目」里查看；可在系统设置移回');
        }
        function restoreFromOld(key) {
            const _prev = (manualOldMap[key] || {}).prevState;
            delete manualOldMap[key]; saveJSON('er_manual_old_v1', manualOldMap);
            const kp = key.split(':'); const kKind = kp[0]; const kId = kp.slice(1).join(':');
            if (kKind === 'token') { const t = tokensData.find(x => x.id === kId); if (t) { t.manualOld = false; if (_prev) t.state = _prev; } }
            if (kKind === 'project') { const p = projectsData.find(x => x.id === kId); if (p) { p.manualOld = false; if (_prev) p.state = _prev; } }
            try { localStorage.removeItem('er_detail'); } catch (e) {}
            closeDrawer(); renderContent(); updateNavBadges(); toast('已移回原库，按规则判定');
        }
        function restoreCurrentItemFromOld() { if (currentSelectedItem && currentKind) restoreFromOld(currentKind + ':' + currentSelectedItem.id); }
        function grokRiskKey(p) { return 'grok:' + (p.name || ''); }
        function isGrokRisk(p) { return !!manualRiskMap[grokRiskKey(p)]; }
        function grokRiskProjects() { return (typeof grokData !== 'undefined' && grokData && grokData.projects ? grokData.projects : []).filter(p => p.xver === 1 && isGrokRisk(p)); }
        function askMoveGrokToRisk(btn) {
            const name = decodeURIComponent(btn.getAttribute('data-gk') || '');
            if (!name) return;
            manualRiskMap['grok:' + name] = { name: name, at: mmdd_hhmm(new Date()) };
            saveJSON('er_manual_risk_v1', manualRiskMap);
            renderContent();
            updateNavBadges();
            toast('已移到高风险，在左侧「高风险」里查看；可在系统设置移回');
        }
        let grokRiskListCache = [];
        function restoreGrokRiskAt(idx) {
            const p = grokRiskListCache[idx];
            if (!p) return;
            restoreFromRisk(grokRiskKey(p));
        }
        function restoreCurrentItemFromRisk() {
            if (!currentSelectedItem || !currentKind) return;
            restoreFromRisk(currentKind + ':' + currentSelectedItem.id);
        }
        function riskMoveButtonHtml() {
            const curIt = currentSelectedItem; if (!curIt || !currentKind) return '';
            const noun = currentKind === 'token' ? '此币' : '此项目';
            const btn = 'flex-1 bg-dark-700 hover:bg-dark-600 text-gray-300 hover:text-white border border-gray-700 px-3 py-2 rounded-lg text-xs font-medium transition-colors';
            const zone = currentKind === 'token' ? tokenZone(curIt) : projectZone(curIt);
            const riskBtn = '<button onclick="moveCurrentItemToRisk()" class="' + btn + '"><i class="fa-solid fa-triangle-exclamation mr-1.5"></i>将' + noun + '移到高风险</button>';
            const oldBtn = zone === 'old' && !curIt.manualOld
                ? '<button disabled class="' + btn + ' opacity-50 cursor-not-allowed"><i class="fa-solid fa-box-archive mr-1.5"></i>已在老项目</button>'
                : '<button onclick="moveCurrentItemToOld()" class="' + btn + '"><i class="fa-solid fa-box-archive mr-1.5"></i>将' + noun + '移到老项目</button>';
            const note = '<div class="text-[10px] text-gray-600 mt-1 text-center">手动移区后不再出现在早期库 / 精选；可在详情或系统设置移回，移回后按规则判定</div>';
            if (curIt.manualOld) return '<div class="flex gap-2"><button onclick="restoreCurrentItemFromOld()" class="flex-1 bg-emerald-500/10 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/30 px-3 py-2 rounded-lg text-xs font-medium transition-colors"><i class="fa-solid fa-rotate-left mr-1.5"></i>已在老项目 · 移回原库</button>' + riskBtn + '</div>' + note;
            if (curIt.manualRisk) return '<div class="flex gap-2"><button onclick="restoreCurrentItemFromRisk()" class="flex-1 bg-emerald-500/10 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/30 px-3 py-2 rounded-lg text-xs font-medium transition-colors"><i class="fa-solid fa-rotate-left mr-1.5"></i>已在高风险 · 移回原库</button>' + oldBtn + '</div>' + note;
            if (curIt.manualKeep) return '<div class="flex gap-2"><button onclick="unkeepCurrentItem()" class="' + btn + '"><i class="fa-solid fa-rotate-left mr-1.5"></i>取消捞回</button>' + riskBtn + oldBtn + '</div>' + note;
            if (zone === 'risk') return '<div class="flex gap-2"><button onclick="keepCurrentItem()" class="flex-1 bg-emerald-500/10 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/30 px-3 py-2 rounded-lg text-xs font-medium transition-colors"><i class="fa-solid fa-rotate-left mr-1.5"></i>捞回早期库</button>' + oldBtn + '</div>' + note;
            return '<div class="flex gap-2">' + riskBtn + oldBtn + '</div>' + note;
        }
        function hideCurrentItem() { moveCurrentItemToRisk(); }
        function unhideItem(key) { restoreFromRisk(key); }
        let hiddenMap = manualRiskMap;
        applyManualRisk();

        let manualKeepMap = loadJSON('er_manual_keep_v1', {});
        function applyManualKeep() {
            tokensData.forEach(t => { if (manualKeepMap['token:' + t.id]) t.manualKeep = true; });
            projectsData.forEach(p => { if (manualKeepMap['project:' + p.id]) p.manualKeep = true; });
        }
        function keepCurrentItem() {
            if (!currentSelectedItem || !currentKind) return;
            const it = currentSelectedItem, kind = currentKind;
            clearManualZone(kind, it.id, 'keep'); manualKeepMap[kind + ':' + it.id] = { name: symName(it) || it.id, at: mmdd_hhmm(new Date()) };
            saveJSON('er_manual_keep_v1', manualKeepMap);
            it.manualKeep = true; it.manualRisk = false; it.manualOld = false;
            closeDrawer();
            renderContent();
            updateNavBadges();
            toast('已捞回原库，在早期库里继续跟踪；可在系统设置取消捞回');
        }
        function unkeepItem(key) {
            delete manualKeepMap[key];
            saveJSON('er_manual_keep_v1', manualKeepMap);
            const kp = key.split(':'); const kKind = kp[0]; const kId = kp.slice(1).join(':');
            if (kKind === 'token') { const t = tokensData.find(x => x.id === kId); if (t) t.manualKeep = false; }
            if (kKind === 'project') { const p = projectsData.find(x => x.id === kId); if (p) p.manualKeep = false; }
            try { localStorage.removeItem('er_detail'); } catch (e) {}
            closeDrawer(); renderContent(); updateNavBadges(); toast('已取消捞回');
        }
        function unkeepCurrentItem() {
            if (!currentSelectedItem || !currentKind) return;
            unkeepItem(currentKind + ':' + currentSelectedItem.id);
        }
        applyManualKeep();

        const _erShardState = { loaded: {}, loading: {} };
        function _erMeta() { return (typeof window !== 'undefined' && window.boardMeta) || null; }
        const _ER_LITE_FIELDS_V1 = ['kind', 'id', 'name', 'symbol', 'ca', 'zone', 'state', 'archived', 'chain', 'src', 'time', 'web', 'reviewScore', 'ageH', 'gmgnChain', 'sourceUrl', 'category', 'displayName', 'discussAuthors', 'whaleTier', 'funder', 'revCode', 'xLink', 'sameCaPeers', 'computeSkip', 'riskMain', 'discussSkip', 'ax', 'lib', 'xver']; // xver=官方号已验真1/待核0(2026-12-27待核不显示计数)
        function _erLiteRaw(meta) {
            if (typeof window !== 'undefined' && window.__erLitePack) return window.__erLitePack;
            return meta && meta.lite;
        }
        function _erLitePack(meta) {
            const l = _erLiteRaw(meta);
            if (Array.isArray(l)) return { rows: l, fields: _ER_LITE_FIELDS_V1 };  // v1 裸数组
            if (l && Array.isArray(l.rows)) return { rows: l.rows, fields: (Array.isArray(l.fields) && l.fields.length) ? l.fields : _ER_LITE_FIELDS_V1 };
            return { rows: [], fields: _ER_LITE_FIELDS_V1 };
        }
        function _erLite() { return _erLitePack(_erMeta()).rows; }
        let _erLiteIdxCache = { fields: null, idx: null, missing: [] };
        function _erLiteIdx(fields) {
            if (_erLiteIdxCache.fields === fields) return _erLiteIdxCache;
            const idx = {}, missing = [];
            fields.forEach((f, i) => { if (typeof f === 'string' && !(f in idx)) idx[f] = i; });
            _ER_LITE_FIELDS_V1.forEach(f => { if (!(f in idx)) missing.push(f); });
            _erLiteIdxCache = { fields: fields, idx: idx, missing: missing };
            return _erLiteIdxCache;
        }
        function _erLiteObj(a, fields) {
            const c = _erLiteIdx(Array.isArray(fields) ? fields : _erLitePack(_erMeta()).fields);  // 集成修复:map(_erLiteObj)会把下标当fields传入
            const _dicts = ((_erLiteRaw(_erMeta()) || {}).dicts) || {};
            const g = n => { if (!(n in c.idx) || !Array.isArray(a)) return undefined; const v = a[c.idx[n]]; return (_dicts[n] && typeof v === 'number') ? (_dicts[n][v] ?? '') : v; };  // lite字典编码解码(2026-12-18首屏体积)
            const ca = g('ca') || null;
            return { kind: g('kind'), id: g('id'), name: g('name') || '', symbol: g('symbol') || '', ca: ca, caFull: ca,
                zone: g('zone') || '', state: g('state') || '', archived7d: !!g('archived'), chain: g('chain') || '', src: g('src') || '', sources: g('src') || '',
                time: g('time') || '', web: g('web') || '', website: g('web') || '', reviewScore: (g('reviewScore') == null ? null : g('reviewScore')),
                ageH: g('ageH'), gmgnChain: g('gmgnChain') || '', sourceUrl: g('sourceUrl') || '', category: g('category') || '', displayName: g('displayName') || '',
                fullName: g('name') || '', contractAddresses: ca ? [ca] : [],
                discussAuthors: (g('discussAuthors') == null ? null : g('discussAuthors')), whaleTier: g('whaleTier') || '', funder: g('funder') || '', revCode: g('revCode') || '', xLink: g('xLink') || '', sameCaPeers: g('sameCaPeers') || [], computeSkip: g('computeSkip') || '', riskMain: g('riskMain') || '', discussSkip: g('discussSkip') || '', ax: g('ax') || '', lib: g('lib') || '', xver: g('xver'),
                _liteMissing: c.missing };
        }
        function _erLiteEffZone(o) {
            const k = o.kind + ':' + o.id;
            if (manualOldMap[k]) return 'old';
            if (manualRiskMap[k]) return 'risk';
            if (typeof manualKeepMap !== 'undefined' && manualKeepMap[k]) {
                const ah = parseFloat(o.ageH); return (!isNaN(ah) && ah > 72) ? 'old' : 'early';
            }
            return o.zone || 'early';
        }
        function _erLiteBase(o) { return !o.archived7d || inWatchlist(o.kind, o.id); }
        function _erLiteCounts() {
            const c = { earlyP: 0, earlyT: 0, meme: 0, risk: 0, old: 0, alllib: 0, grokManualRisk: 0, premium: 0, grokEarly: 0, grokTotal: 0, archived: 0, todayEarlyP: 0, todayEarlyT: 0, todayMeme: 0, todayRisk: 0, todayOld: 0, todayAlllib: 0, todayPremium: 0 }; const _todayBJ = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' });
            const grokNames = new Set();
            _erLite().forEach(a => { const o = _erLiteObj(a);
                if (o.kind === 'grok') { grokNames.add(o.id); if (o.xver === 1) { c.grokTotal++; if ((o.zone || '') === 'early' && !manualRiskMap[o.id]) c.grokEarly++; } return; }
                if (o.kind !== 'token' && o.kind !== 'project') return;
                if (o.archived7d && !inWatchlist(o.kind, o.id)) c.archived++;
                if (!_erLiteBase(o)) return;
                c.alllib++;
                const _isToday = String(o.time || '').slice(0, 10) === _todayBJ;
                if (_isToday) c.todayAlllib++;
                const z = _erLiteEffZone(o);
                const _lib = z === 'old' ? 'old' : z === 'risk' && manualRiskMap[o.kind + ':' + o.id] ? 'risk'
                    : (o.lib || (z === 'meme' ? 'meme' : z === 'risk' ? 'risk' : z === 'old' ? 'old'
                    : (o.kind === 'token' || (o.kind === 'project' && o.ca)) ? 'early_ca' : 'early_project'));
                const _xPendingHide = o.xver === 0; // 2026-12-27 Ava:无验真不显示全库,左栏计数同口径(全量/搜索仍可查)
                if (_isToday && !_xPendingHide) { if (_lib === 'risk') c.todayRisk++; else if (_lib === 'old') c.todayOld++; else if (_lib === 'meme') c.todayMeme++; else if (_lib === 'early_ca') c.todayEarlyT++; else c.todayEarlyP++; if ((z === 'early' || z === 'meme') && o.state === '精选') c.todayPremium++; }
                if (!_xPendingHide) { if (_lib === 'risk') c.risk++; else if (_lib === 'old') c.old++; else if (_lib === 'meme') c.meme++; else if (_lib === 'early_ca') c.earlyT++; else c.earlyP++; if ((z === 'early' || z === 'meme') && o.state === '精选') c.premium++; }
            });
            Object.keys(manualRiskMap || {}).forEach(k => { if (k.startsWith('grok:') && grokNames.has(k)) c.grokManualRisk++; });
            c.risk += c.grokManualRisk;
            return c;
        }

        function _erLiteReady() {
            const m = _erMeta();
            if (!m || !m.shards || !m.shards.lite) return true;
            return !!_erShardState.loaded.lite;
        }
        function _erEnsureLite() {
            if (_erLiteReady()) return Promise.resolve(true);
            return _erLoadShard('lite').then(function () {
                updateNavBadges();
                if (['home', 'alllib', 'search', 'watchlist', 'track', 'sources', 'raw'].includes(currentTab)) renderContent();
                return true;
            }).catch(function () {
                if (['alllib', 'search'].includes(currentTab)) renderContent();
                return false;
            });
        }
        function _erLiteLoadingHtml(what) {
            return '<div class="er-empty er-empty-lg"><p class="text-sm text-gray-300">' + what + '加载中…</p><p class="text-xs text-gray-500 mt-1">数据到齐后一次显示全部，不先显一部分。</p></div>';
        }

        const _seenPrev = { alllib: null, raw: null };
        function _seenKey(tab) { return tab === 'raw' ? 'er_seen_raw' : 'er_seen_alllib'; }
        function _seenMaxTime(tab) {
            let mx = '';
            _erLite().forEach(a => { const o = _erLiteObj(a);
                if (o.kind !== 'token' && o.kind !== 'project') return;
                if (!_erLiteBase(o)) return;
                if (tab === 'raw' && !((_erLiteEffZone(o) === 'early' || _erLiteEffZone(o) === 'meme') && o.state === '精选')) return;
                if (String(o.time || '') > mx) mx = String(o.time || '');
            });
            return mx;
        }
        function _seenWatermark(tab) {
            try {
                let v = localStorage.getItem(_seenKey(tab));
                if (v == null) { v = _seenMaxTime(tab); localStorage.setItem(_seenKey(tab), v); }
                return v || '';
            } catch (e) { return ''; }
        }
        function _seenNewCount(tab) {
            const wm = _seenWatermark(tab);
            if (!wm) return 0;
            let n = 0;
            _erLite().forEach(a => { const o = _erLiteObj(a);
                if (o.kind !== 'token' && o.kind !== 'project') return;
                if (!_erLiteBase(o)) return;
                if (tab === 'raw' && !((_erLiteEffZone(o) === 'early' || _erLiteEffZone(o) === 'meme') && o.state === '精选')) return;
                if (String(o.time || '') > wm) n++;
            });
            return n;
        }
        function _seenEnter(tab) {
            if (tab !== 'alllib' && tab !== 'raw') return;
            _seenPrev[tab] = _seenWatermark(tab);
            try { localStorage.setItem(_seenKey(tab), _seenMaxTime(tab)); } catch (e) {}
        }
        function _isNewSince(time, tab) {
            const wm = _seenPrev[tab];
            return !!(wm && String(time || '') > wm);
        }
        function updateSeenDots() {
            [['alllib', 'mDotAlllib'], ['raw', 'mDotRaw']].forEach(function (pair) {
                const el = document.getElementById(pair[1]);
                if (!el) return;
                const n = currentTab === pair[0] ? 0 : _seenNewCount(pair[0]);
                el.textContent = n > 99 ? '99+' : String(n);
                el.classList.toggle('on', n > 0);
            });
        }
        function pendingTxt() {
            const o = (typeof opsData !== 'undefined' && opsData) ? opsData : null;
            return '待判 ' + (o && o.judge_pending != null ? o.judge_pending : '—') + (o && o.first_judge_timeout15 ? '（含首判超时' + o.first_judge_timeout15 + '）' : '') + ' · 待评 ' + (o && o.score_pending != null ? o.score_pending : '—');
        }
        function _erShardForTab(tab) {
            return { projects: ['risk'], risk: ['risk', 'grok'], old: ['old'], watchlist: ['risk', 'old', 'lite'],
                mobai: ['mobai'], grok: ['grok'], xkitlib: xkitLibView === 'all' ? ['xkit', 'xkitall'] : ['xkit'], sources: ['ops'], rules: ['rules'] }[tab] || [];
        }
        function _erNeedsShards(tab) {
            const m = _erMeta(); if (!m || !m.shards) return [];
            return _erShardForTab(tab).filter(n => m.shards[n] && !_erShardState.loaded[n]);
        }
        function _erApplyShard(name) {
            if (name === 'risk' || name === 'old') {
                const d = (window.__erShardData || {})[name] || {};
                const tIds = new Set(tokensData.map(x => x.id)), pIds = new Set(projectsData.map(x => x.id));
                (d.tokens || []).forEach(t => { if (!tIds.has(t.id)) tokensData.push(t); });
                (d.projects || []).forEach(x => { if (!pIds.has(x.id)) projectsData.push(x); });
                applyManualRisk(); applyManualKeep(); _siteGroups = null;
            } else if (name === 'lite') {
                if (!window.__erLitePack) throw new Error('lite pack missing');
            } else if (name === 'search') {
                if (!window.__erSearchText || typeof window.__erSearchText !== 'object') throw new Error('search pack missing');
                _erSearchText = window.__erSearchText;
            } else if (name === 'mobai') {
                if (!Array.isArray(window.mobaiData)) throw new Error('mobai pack missing');
                mobaiData = window.mobaiData;
                if (window.mobaiSiteWatch) mobaiSiteWatch = window.mobaiSiteWatch;
            } else if (name === 'grok') {
                if (!window.grokData || !Array.isArray(window.grokData.projects)) throw new Error('grok pack missing');
                grokData = window.grokData;
            } else if (name === 'xkit') {
                if (!window.xkitLibrary || !Array.isArray(window.xkitLibrary.projects)) throw new Error('xkit pack missing');
                xkitLibrary = window.xkitLibrary;
            } else if (name === 'xkitall') {
                if (!Array.isArray(window.xkitAllPosts)) throw new Error('xkitall pack missing');
                xkitAllPosts = window.xkitAllPosts;
            }
            _erShardState.loaded[name] = true;
        }
        function _erLoadShardFile(name, file, attempt) {
            return new Promise(function (resolve, reject) {
                const sc = document.createElement('script');
                const _sig = (_erMeta() && _erMeta().sig) || '';
                let _src = /^board_[a-z]+\.js$/.test(file) && _sig ? file + '?v=' + _sig : file;
                if (attempt) _src += (_src.indexOf('?') >= 0 ? '&' : '?') + 'r=' + attempt + '-' + Date.now();
                sc.src = _src;
                let _done = false;
                const _timer = setTimeout(function () {
                    if (_done) return; _done = true; sc.remove();
                    reject(new Error('shard timeout ' + name));
                }, 45000);
                sc.onload = function () {
                    if (_done) return; _done = true; clearTimeout(_timer); sc.remove();
                    try { _erApplyShard(name); resolve(true); } catch (e) { reject(e); }
                };
                sc.onerror = function () {
                    if (_done) return; _done = true; clearTimeout(_timer); sc.remove();
                    reject(new Error('shard ' + name));
                };
                document.head.appendChild(sc);
            });
        }
        function _erLoadShardRetry(name, file) {
            const _try = function (attempt) {
                return _erLoadShardFile(name, file, attempt).catch(function (err) {
                    if (attempt >= 2) throw err;
                    const _wait = attempt === 0 ? 1000 : 3000;
                    return new Promise(function (r) { setTimeout(r, _wait); }).then(function () {
                        if (attempt === 0) {
                            return fetch('version.json?t=' + Date.now(), { cache: 'no-store' })
                                .then(function (r) { if (!r.ok) throw err; return r.json(); })
                                .then(function (ver) {
                                    const nf = ver && ver.shards && ver.shards[name];
                                    if (nf && /^board_(risk|old|mobai|grok|xkitall|xkit|ops|rules|search|lite)(\.[a-f0-9]+)?\.js$/.test(nf)) {
                                        const mm = _erMeta(); if (mm && mm.shards) mm.shards[name] = nf;
                                        file = nf;
                                    }
                                }).catch(function () {})
                                .then(function () { return _try(1); });
                        }
                        return _try(2);
                    });
                });
            };
            return _try(0);
        }
        function _erLoadShard(name) {
            if (_erShardState.loaded[name]) return Promise.resolve(true);
            if (_erShardState.loading[name]) return _erShardState.loading[name];
            const m = _erMeta(); const file = m && m.shards && m.shards[name];
            if (!file || !/^board_(risk|old|mobai|grok|xkitall|xkit|ops|rules|search|lite)(\.[a-f0-9]+)?\.js$/.test(file)) return Promise.resolve(false);
            _erShardState.loading[name] = _erLoadShardRetry(name, file).then(function (v) {
                delete _erShardState.loading[name];
                return v;
            }, function (err) {
                delete _erShardState.loading[name];
                throw err;
            });
            return _erShardState.loading[name];
        }
        function _erEnsureTabShards(tab) {
            const need = _erNeedsShards(tab);
            if (!need.length) return Promise.resolve(false);
            const c = document.getElementById('tabContent');
            if (c) c.innerHTML = '<div class="space-y-3 p-1" aria-label="正在加载本页数据">' + '<div class="h-5 w-40 rounded bg-dark-700 animate-pulse"></div>' + '<div class="h-24 rounded-lg bg-dark-800 animate-pulse"></div>'.repeat(3) + '<p class="text-xs text-gray-500">正在加载本页数据…</p></div>';
            return Promise.all(need.map(_erLoadShard)).then(function () {
                updateNavBadges();
                if (currentTab === tab) renderContent();
                return true;
            }).catch(function () {
                if (currentTab === tab && c) c.innerHTML = '<div class="er-empty er-empty-lg"><p class="text-sm text-rose-300">本页数据加载失败，网络可能不稳。</p><button onclick="switchTab(currentTab)" class="mt-3 bg-rose-600 hover:bg-rose-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold">重试加载</button></div>';
                return false;
            });
        }
        function _erEnsureItemShard(kind, id) {
            const pool = kind === 'token' ? tokensData : projectsData;
            if (pool.some(x => x.id === id)) return Promise.resolve(true);
            const hit = _erLite().map(a => _erLiteObj(a)).find(o => o.kind === kind && o.id === id);
            const zone = hit ? _erLiteEffZone(hit) : null;
            const shard = zone === 'risk' ? 'risk' : zone === 'old' ? 'old' : null;
            if (!shard) return Promise.resolve(false);
            return _erLoadShard(shard).then(() => pool.some(x => x.id === id)).catch(() => false);
        }
        window.__erShards = { state: _erShardState, load: _erLoadShard, needs: _erNeedsShards };
        function _erPreloadShards(names) {
            const conn = navigator.connection || {};
            if (conn.saveData || /2g/.test(conn.effectiveType || '')) return;
            (names || ['rules']).reduce(function (chain, n) {
                return chain.then(function () { return _erLoadShard(n).catch(function () {}); });
            }, Promise.resolve());
        }
        (function () {
            const kick = function () { setTimeout(function () { _erPreloadShards(); }, 8000); };
            if (document.readyState === 'complete') kick(); else window.addEventListener('load', kick);
            const hover = function (e) {
                const a = e.target.closest && e.target.closest('a[id^="nav-"]');
                if (!a) return;
                const tab = a.id.slice(4);
                const need = _erNeedsShards(tab);
                if (need.length) _erPreloadShards(need);
            };
            document.addEventListener('mouseover', hover, { passive: true });
            document.addEventListener('touchstart', hover, { passive: true });
        })();


        let xkitLibView = 'projects';
        let _xkitAllLoadErr = false;
        function xkitSetView(v) {
            xkitLibView = v;
            const _m = _erMeta();
            if (v === 'all' && !_erShardState.loaded.xkitall && _m && _m.shards && _m.shards.xkitall
                    && !(xkitLibrary && Array.isArray(xkitLibrary.all))) {
                _xkitAllLoadErr = false; renderContent();
                _erLoadShard('xkitall').then(function () {
                    if (currentTab === 'xkitlib' && xkitLibView === 'all') renderContent();
                }).catch(function () {
                    _xkitAllLoadErr = true;
                    if (currentTab === 'xkitlib' && xkitLibView === 'all') renderContent();
                });
                return;
            }
            renderContent();
        }
        function xkitSumToggle(el) { el.classList.toggle('line-clamp-2'); const o = el.querySelector('.xkit-orig'); if (o) o.classList.toggle('hidden'); }
        function renderXkitLib() {
            const lib = (typeof xkitLibrary !== 'undefined' && xkitLibrary) ? xkitLibrary : { keywords: [], filtered: [], all: [], stats: {} };
            const kw = lib.keywords || [], filtered = lib.filtered || [], pending = lib.pending || [], st = lib.stats || {}; const allRaw = Array.isArray(lib.all) ? lib.all : (Array.isArray(xkitAllPosts) ? xkitAllPosts : null); const all = allRaw || []; const allCount = lib.allCount != null ? lib.allCount : all.length; const projectsAll = ((lib.projects && lib.projects.length) ? lib.projects : filtered.concat(pending)).filter(p => p.xver === 1); const oldProjects = projectsAll.filter(p => p.zoneLabel === '老项目区'); const issuedProjects = projectsAll.filter(p => p.zoneLabel === '已发币区'); const projects = projectsAll.filter(p => p.zoneLabel !== '老项目区' && p.zoneLabel !== '已发币区'); // 关键词库只显新项目带官网，老项目/已发币不占层全量/老库/搜索查(2026-12-24 Ava);待核区成层展示不隐藏(2026-12-25 Ava截图:项目库26只见3条)
            const devBadge = p => p.xkit_ca_status === 'pending'
                ? '<span class="text-[10px] bg-rose-500/10 text-rose-300 border border-rose-500/30 px-1.5 py-0.5 rounded">CA待核</span>'
                : (p.xkit_dev_pending
                    ? '<span class="text-[10px] bg-orange-500/15 text-orange-300 border border-orange-500/25 px-1.5 py-0.5 rounded">开发者待确认</span>'
                    : '<span class="text-[10px] bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded">开发者已具名</span>');
            const fmtN = v => { if (v == null || v === '') return '未知'; const n = Number(String(v).replace(/,/g, '')); if (!isFinite(n)) return escH(String(v)); return n >= 10000 ? (n / 10000).toFixed(1).replace(/\.0$/, '') + '万' : String(n); };
            const fmtBj = v => { if (!v) return ''; const str = String(v).trim(); if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str.slice(5); const d = new Date(str.replace('·', ' ')); if (isNaN(d)) return ''; const parts = {}; new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).forEach(pt => parts[pt.type] = pt.value); return `${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`; };
            const postWhen = p => { const raw = p.post_date || p.first_seen_at; const bj = fmtBj(raw); if (!bj) return '<span class="whitespace-nowrap">发帖时间待核</span>'; return `<span class="font-mono text-gray-400 whitespace-nowrap" title="推文时间（北京时间）">${escH(bj)}</span>`; };
            const heatNum = v => { const n = Number(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(n) ? n : 0; };
            const heatTxt = x => {
                const r = heatNum(x.replies), rp = heatNum(x.reposts), lk = heatNum(x.likes), vw = heatNum(x.views);
                const txt = ((x.text || x.summary || '') + ' ' + (x.zh || x.summary_zh || ''));
                const isAirdrop = /giveaway|airdrop|白名单|抽奖|drop\s+(your\s+)?wallet|\bWL\b/i.test(txt);
                const isBot = !isAirdrop && r >= 20 && (lk < r || rp < 3);
                const ok = !isAirdrop && !isBot;
                const cell = (label, v, th) => `${label} <b class="${ok && heatNum(v) >= th ? 'text-emerald-300 font-bold' : 'text-gray-200'}">${fmtN(v)}</b>`;
                const badge = isAirdrop ? ' <span class="text-[10px] bg-gray-500/10 text-gray-300 border border-gray-500/30 px-1.5 py-0.5 rounded">疑似空投互动</span>'
                    : isBot ? ' <span class="text-[10px] bg-gray-500/15 text-gray-400 border border-gray-500/25 px-1.5 py-0.5 rounded">疑似机器人回复</span>'
                    : (r >= 15 && rp >= 8 && lk >= 40) ? ' <span class="text-[10px] bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded font-semibold">社区热度高</span>' : '';
                return `${cell('回复', x.replies, 20)} · ${cell('转帖', x.reposts, 10)} · ${cell('赞', x.likes, 50)} · ${cell('浏览', x.views, 10000)}${badge}`;
            };
            const xkitKwChips = x => (x.kw || []).map(k => `<span class="text-[10px] bg-dark-700 border border-gray-700 text-gray-300 rounded px-1.5 py-0.5 whitespace-nowrap">${escH(k)}</span>`).join('');
            const sumHtml = (orig, zh) => {
                const main = zh || orig || '';
                if (!main) return '';
                const origBlock = (zh && orig) ? `<span class="xkit-orig hidden text-gray-500"><br>原文：${escH(orig)}</span>` : '';
                return `<div class="xkit-sum line-clamp-2 break-words text-xs text-gray-300 leading-snug mt-1" title="点开看全文${(zh && orig) ? '+原文' : ''}" onclick="xkitSumToggle(this)">${zh ? '<span class="text-gray-600">中译 </span>' : ''}${escH(main)}${origBlock}</div>`;
            };
            const metaLine = (who, when, x) => `<div class="text-[11px] text-gray-500 mt-0.5 flex flex-wrap gap-x-2.5"><span>${who}</span>${when}<span>粉丝 ${fmtN(x.followers)} · 关注 ${fmtN(x.following)}</span><span>${heatTxt(x)}</span></div>`;
            const xAcctLink = (raw, cls, emptyLabel) => { const h = String(raw || '').replace(/^https?:\/\/(x|twitter)\.com\//i, '').replace(/^@/, '').split(/[/?#]/)[0]; return /^[A-Za-z0-9_]{1,20}$/.test(h) ? '<a class="' + (cls || '') + '" href="https://x.com/' + escH(h) + '" target="_blank" rel="noopener" onclick="event.stopPropagation()" title="@' + escH(h) + '">@' + escH(h) + '</a>' : '<span class="' + (cls || '') + '">' + escH(h ? '@' + h : (emptyLabel || '')) + '</span>'; }; // X账号点跳主页(2026-12-21)
            const tabBtn = (v, label, n) => `<button onclick="xkitSetView('${v}')" class="px-3 py-1.5 rounded-lg text-xs font-medium ${xkitLibView === v ? 'bg-indigo-600 text-white' : 'bg-dark-700 text-gray-300 hover:text-white'}">${label} ${n}</button>`;
            let body = '';
            if (xkitLibView !== 'all') {
                const zoneCls = z => z === '精选' || z === '早期区' ? 'demo-good' : z === 'MEME库' ? 'demo-good' : z === '高风险区' ? 'demo-bad' : z === '老项目区' ? 'demo-faint' : 'demo-wait';
                const xkitProjRow = p => {
                    const poster = p.posterHandle || String(p.twitter || '').replace(/^https?:\/\/(x|twitter)\.com\//i, '').replace(/^@/, '').split(/[/?#]/)[0];
                    const official = p.officialHandle || '';
                    const d = p.discuss || {};
                    const discN = d.stable != null ? d.stable : null;
                    const disc = discN != null ? {t: discN + ' 人', c: discN >= 5 ? 'demo-good' : discN === 0 ? 'demo-bad' : 'demo-orange'} : {t: '待查', c: 'demo-faint'};
                    const threadN = d.thread_real_authors != null ? '推文讨论者真' + d.thread_real_authors + '人' : '推文讨论者待查';
                    const ax = axOf(p); const axVals = ax.filter(v => v != null); const axLow = axVals.length ? Math.min.apply(null, axVals) : null;
                    const axHtml = ax.map((v, i) => v == null ? '<span class="demo-num demo-faint" title="' + (['产品','团队','币价'][i] + '待核') + '">—</span>' : '<span class="demo-num ' + (axLow != null && v === axLow && v < 50 ? 'demo-low' : v >= 60 ? 'demo-good' : 'demo-bad') + '">' + v + '</span>').join('');
                    const rev = reviewShort({review: p.review, reviewScore: p.ai_score});
                    const twReg = demoDateOnly(p.twitterRegistered || ''); const domReg = demoDateOnly(p.domainRegistered || '');
                    const twDays = twReg ? Math.floor((Date.now() - Date.parse(twReg + 'T00:00:00+08:00')) / 86400000) : null;
                    const twOk = twDays != null && twDays >= 0;
                    const domDays = domReg ? Math.floor((Date.now() - Date.parse(domReg + 'T00:00:00+08:00')) / 86400000) : null;
                    const tokenTxt = p.tokenLabel || (p.xkit_ca_status === 'pending' || p.projectCaStatus === 'pending' ? 'CA待核' : p.xkit_ca_status === 'verified' || p.tokenLaunched ? '已发' : p.projectCaStatus === 'mainnet_no_ca' || p.xkit_ca_status === 'mainnet_no_ca' ? '主网币·无CA' : p.xkit_ca_status === 'not_launched' && !p.ca ? '未发' : '发币待核');
                    const play = String(p.play || '待深审').replace(/^玩法/, '');
                    const devSt = p.devStatus || p.xkit_dev_status || 'unchecked';
                    const devTxt = devSt === 'named' ? '具名' : devSt === 'anon_24h' ? '匿名' : devSt === 'pending' ? '待确认' : '未查';
                    const ev = [];
                    ev.push(['推特讨论', extDiscussLine(p).replace(/<[^>]+>/g, '') || '待查']);
                    ev.push(['命中关键词', (p.kw || []).join(' · ') || '待核']);
                    ev.push(['发帖作者', escH((p.posterRole || '发帖作者') + (poster ? ' @' + poster : '')) + (official && official !== poster ? ' · 官方号 @' + escH(official) : '')]);
                    if (p.twitterRegNote) ev.push(['推特注册证据', escH(p.twitterRegNote)]);
                    if (p.domainRegNote) ev.push(['域名注册证据', escH(p.domainRegNote)]);
                    if (p.identityNote) ev.push(['身份标记', escH(p.identityNote)]);
                    if (p.oldReason) ev.push(['老项目依据', escH(p.oldReason + '（无CA口径：推特>30天/域名>90天；有CA只看池龄）')]);
                    ev.push(['发币证据', escH(p.tokenEvidence || tokenTxt)]);
                    ev.push(['热度', '回复 ' + fmtN(p.replies) + ' · 转帖 ' + fmtN(p.reposts) + ' · 赞 ' + fmtN(p.likes) + ' · 浏览 ' + fmtN(p.views) + ' · 粉丝 ' + fmtN(p.followers)]);
                    if (p.reason) ev.push(['漏斗判定', escH(p.reason)]);
                    if (p.marketing_label) ev.push(['营销嫌疑', escH(p.marketing_label)]);
                    if (p.ca) ev.push([p.caVerified ? '合约地址（已核）' : '合约地址（未核，只进证据）', '<code>' + escH(p.ca) + '</code>']);
                    if (p.source_url) ev.push(['来源原文', '<a href="' + escH(p.source_url) + '" target="_blank" rel="noopener">原帖 ↗</a>']);
                    const evKey = 'xkit:' + (p.id || p.website || p.name); const evOpen = !!demoEvidenceOpen[evKey];
                    const acctHtml = official ? '<a href="https://x.com/' + escH(official) + '" target="_blank" rel="noopener" title="官方号">@' + escH(official) + '</a>' : poster ? '<a href="https://x.com/' + escH(poster) + '" target="_blank" rel="noopener" title="发帖作者，非官方号">作者 @' + escH(poster) + '</a>' : '<span class="demo-wait">官方号待核</span>';
                    const row = '<tr data-xkit-row="project" class="demo-row' + (p.zoneLabel === '老项目区' || p.zoneLabel === '高风险区' ? ' demo-plain' : '') + '">'
                    + '<td class="demo-cell" data-l="项目"><div class="demo-name">' + (p.website ? '<a href="' + escH(p.website) + '" target="_blank" rel="noopener" title="' + escH(p.website) + '">' + escH(p.name || '') + ' <span class="demo-faint">↗</span></a>' : escH(p.name || '')) + '</div><div class="demo-links">' + acctHtml + '</div></td>'
                    + '<td class="demo-cell" data-l="状态 · 分类"><span class="demo-status ' + zoneCls(p.zoneLabel) + '">' + escH(p.zoneLabel || '未进主库') + '</span><span class="demo-cat" title="' + escH(p.siteClass || '分类待核') + '">' + escH(p.siteClass || '分类待核') + '</span>' + (p.zoneLabel === 'CA待核' ? '<span class="demo-l3 demo-wait">待核=查不清</span>' : p.zoneLabel === '待核区' ? '<span class="demo-l3 demo-wait">待核=查不清·等查清' + (p.entranceExcludeReason ? '·' + escH(String(p.entranceExcludeReason).replace(/^待核：/, '')) : '') + '</span>' : (p.zoneLabel === '未进主库' || p.zoneLabel === '观察等待') ? '<span class="demo-l3 demo-wait">未进主库·等确认</span>' : p.zoneLabel === '高风险区' ? '<span class="demo-l3 demo-bad">高风险=有硬伤</span>' : p.zoneLabel === '老项目区' ? '<span class="demo-l3">' + escH(p.mainBoardNote || '') + (p.oldReason ? '·' + escH(p.oldReason) : '') + (p.tokenLabel === 'CA待核' ? '·CA待核' : '') + '</span>' : '') + (p.identityFlag ? '<span class="demo-l3 demo-bad" title="' + escH(p.identityNote || '') + '">' + escH(p.identityFlag) + '</span>' : '') + '</td>'
                    + '<td class="demo-cell demo-c-intro" data-l="简介 · 简评"><div class="demo-intro" title="' + escH(p.intro || p.summary_zh || p.summary || '') + '">' + escH(p.intro || p.summary_zh || p.summary || '简介待核') + '</div><div class="demo-concl" title="' + escH(p.concl || '') + '">' + escH(p.concl || '简评待生成') + '</div></td>'
                    + '<td class="demo-cell demo-ai" data-l="AI 首评 · 复评">' + (p.ai_score != null ? '<span class="demo-num ' + (p.ai_score >= 60 ? 'demo-good' : 'demo-bad') + '">' + p.ai_score + '</span>' : '<span class="demo-l1 demo-faint">待评</span>') + '<span class="demo-l2" title="' + escH(rev.title || '') + '">' + escH(rev.lab) + '</span></td>'
                    + '<td class="demo-cell demo-scores" data-l="产品 / 团队 / 币价">' + axHtml + '</td>'
                    + '<td class="demo-cell" data-l="开发者"><span class="demo-l1" title="' + escH(p.dev_label || devTxt) + '"><span class="demo-dot ' + (devSt === 'named' ? 'demo-good' : 'demo-wait') + '"></span>' + escH(devTxt) + '</span><span class="demo-l2" title="' + escH(p.dev_label || '') + '">' + escH(p.dev_label || '') + '</span></td>'
                    + '<td class="demo-cell demo-nums" data-l="推特注册 / 域名注册 / 发币"><span class="demo-l1 ' + (twOk ? (twDays > 30 ? 'demo-bad' : '') : 'demo-wait') + '" title="' + escH(p.twitterRegNote || ('推特注册 ' + (twReg || '待核'))) + '">' + (twOk ? twReg + (p.twitterRegStatus === '母项目号' ? '·母号' : '') : escH(p.twitterRegStatus === '作者号' ? '无官方号' : (p.twitterRegStatus || '待核'))) + '</span><span class="demo-l2 ' + (domReg && domDays >= 0 ? (domDays > 90 && p.domainRegStatus !== '母域名' ? 'demo-bad' : '') : 'demo-wait') + '" title="' + escH(p.domainRegNote || ('域名注册 ' + (domReg || '待核'))) + '">' + (domReg && domDays >= 0 ? domReg + (p.domainRegStatus === '母域名' ? '·母域名' : '') : escH(p.domainAgeDays != null && p.domainRegStatus !== '日期待核' ? '域名 ' + p.domainAgeDays + ' 天' : p.domainRegStatus || '待核')) + '</span><span class="demo-l3" title="' + escH(p.tokenEvidence || '') + '">' + escH(tokenTxt) + '</span></td>'
                    + '<td class="demo-cell demo-nums" data-l="讨论真人 / 玩法 / 推文讨论者"><span class="demo-l1 demo-disc ' + disc.c + '">' + disc.t + '</span><span class="demo-l2 ' + (/真新|全新/.test(play) ? 'demo-good' : play === '复制' ? 'demo-bad' : '') + '">' + escH(play) + '</span><span class="demo-l3">' + escH(threadN) + '</span></td>'
                    + '<td class="demo-cell demo-latest demo-c-latest" data-l="最新推文更新"><span class="demo-l1">' + escH(fmtBj(p.post_date || p.first_seen_at) || '待核') + '</span><span class="demo-l2" title="' + escH(p.summary_zh || p.summary || '') + '">' + escH(p.latestTweet || p.summary_zh || p.summary || '') + '</span></td>'
                    + '<td class="demo-cell demo-src" data-l="来源脚本 · 发现"><span class="demo-l1"><code title="' + escH((p.kw || []).join(' · ')) + '">xkit关键词</code></span><span class="demo-l2">' + escH(fmtBj(p.first_seen_at) || '待核') + '</span></td>'
                    + '<td class="demo-cell demo-ops" data-l="操作" onclick="event.stopPropagation()"><span class="demo-btn-row">'
                    + (p.boardId ? '<button class="demo-op" onclick="' + (p.boardKind === 'token' ? 'openTokenDetail' : 'openProjectDetail') + '(' + jsArg(p.boardId) + ')">查看详情</button>' : '')
                    + (p.source_url ? '<a class="demo-op" style="display:inline-flex;align-items:center;text-decoration:none" href="' + escH(p.source_url) + '" target="_blank" rel="noopener">原帖 ↗</a>' : '')
                    + '</span><button class="demo-ev-btn" aria-expanded="' + (evOpen ? 'true' : 'false') + '" onclick="toggleDemoEvidence(this,' + jsArg(evKey) + ')">证据 ' + (evOpen ? '▴' : '▾') + '</button></td></tr>';
                    const evRow = '<tr class="demo-ev-row" style="display:' + (evOpen ? '' : 'none') + '"><td colspan="11"><div class="demo-ev-body">' + ev.map(e => '<div class="demo-ev"><span class="demo-k">' + escH(e[0]) + '</span><span>' + e[1] + '</span></div>').join('') + '</div></td></tr>';
                    return row + evRow;
                };
                const sorted = projects.slice().sort((a, b) => String(b.first_seen_at || b.post_date || '').localeCompare(String(a.first_seen_at || a.post_date || '')));
                const layers = [
                    ['早期 / 精选', '已进早期区、MEME或精选', sorted.filter(p => ['精选','早期区','MEME库'].includes(p.zoneLabel))],
                    ['CA待核', '待核=查不清：声称已发币但合约核不实，不推不买，每轮复查', sorted.filter(p => p.zoneLabel === 'CA待核')],
                    ['未进主库·等确认', '还没资格进主库查（帖子旧/第三方先发等），等确认后自动进主库', sorted.filter(p => p.zoneLabel === '未进主库')],
                    ['观察等待', '观察=等确认：已进主库判改良/复制/待深审，折叠等回流', sorted.filter(p => p.zoneLabel === '观察等待')],
                    ['待核·等查清', '待核=查不清：官方号/年龄等没查清，压精选推送，每轮复查，查清自动分层', sorted.filter(p => p.zoneLabel === '待核区')],
                    ['高风险', '高风险=有硬伤：已分区高风险，标记去向不隐藏', sorted.filter(p => p.zoneLabel === '高风险区')],
                    ['其他待核', '标签未归层，待核不隐藏', sorted.filter(p => !['精选','早期区','MEME库','CA待核','未进主库','观察等待','待核区','高风险区'].includes(p.zoneLabel))],
                ]; // 老项目/已发币层不占新项目层(2026-12-24 Ava)：在全量帖/老项目库/顶部搜索
                const layerHtml = ([title, desc, list]) => {
                    if (!list.length) return '';
                    const head = list.slice(0, 10), rest = list.slice(10);
                    const tbl = rows => demoTableOpen('xkit') + rows.map(xkitProjRow).join('') + '</tbody></table></div>';
                    return '<div class="mt-4"><h3 class="text-sm font-bold text-white">' + title + ' <span class="text-xs text-gray-500 font-normal">' + list.length + ' 个项目 · ' + desc + '</span></h3><div class="mt-2">' + tbl(head)
                        + (rest.length ? '<details class="mt-2"><summary class="text-xs font-semibold text-gray-300 cursor-pointer">展开其余 ' + rest.length + ' 个</summary><div class="mt-2">' + tbl(rest) + '</div></details>' : '')
                        + '</div></div>';
                };
                const _twSum = '<div class="text-[11px] text-gray-300 mt-2">本库只显新项目带官网 · 项目库 ' + projects.length + ' 个=各层之和（只显已验真官方号）· 老项目 ' + oldProjects.length + ' 个、已发币 ' + issuedProjects.length + ' 个不在本页展示（全量帖 / 老项目库 / 顶部搜索可查）· 老项目标准：推特注册&gt;30天 / 域名&gt;90天 / 池龄&gt;72h（未验真不判老）</div>';
                body = sorted.length ? _twSum + layers.map(layerHtml).join('') : '<div class="er-empty">暂无项目</div>';
            } else {
                const xkitAllRow = x => {
                    const board = x.verdict === 'board';
                    const status = board ? '过硬规则·进候选' : '已过滤';
                    const reason = board ? (x.reason || '带官网进项目库判定') : (x.reason || x.verdict || '原因待核');
                    const web = x.website || '';
                    const dom = web ? web.replace(/^https?:\/\//, '').split('/')[0] : '';
                    const intro = x.zh || x.text || '';
                    const cas = x.cas || [];
                    const token = cas.length ? 'CA待核' : '未发币（无CA）';
                    const disc = x.discuss && x.discuss.stable != null ? x.discuss.stable + ' 人' : (board ? '待查' : '已过滤·不查');
                    const when = fmtBj(x.date) || '发帖时间待核';
                    const noWebTxt = x.link_expand_failed ? '官网链接待展开' : (x.has_link ? '链接非官网' : '无官网');
                    return '<tr data-xkit-row="all" class="demo-row">'
                    + '<td class="demo-cell" data-l="项目"><div class="demo-name">' + (web ? '<a href="' + escH(web) + '" target="_blank" rel="noopener" title="' + escH(web) + '">' + escH(dom) + ' <span class="demo-faint">↗</span></a>' : '<span title="' + escH(noWebTxt) + '">' + escH(noWebTxt) + '</span>') + '</div><span class="demo-l2">' + xAcctLink(x.handle, '', '@') + '</span></td>'
                    + '<td class="demo-cell" data-l="状态 · 分类"><span class="demo-status ' + (board ? 'demo-good' : 'demo-faint') + '">' + escH(status) + '</span><span class="demo-cat" title="' + escH(reason) + '">' + escH(reason) + '</span></td>'
                    + '<td class="demo-cell demo-c-intro" data-l="简介 · 简评"><div class="demo-intro" title="' + escH(intro) + '">' + escH(intro || '简介待核') + '</div><div class="demo-l2" title="' + escH(reason) + '">' + escH(reason) + '</div></td>'
                    + '<td class="demo-cell demo-ai" data-l="AI 首评 · 复评">' + (board && x.ai_score != null ? '<span class="demo-num">' + x.ai_score + '</span>' : '<span class="demo-l1 demo-faint">' + (board ? '待评' : '未评') + '</span>') + '<span class="demo-l2">' + (board ? '进库判定中' : '已过滤不评') + '</span></td>'
                    + '<td class="demo-cell demo-scores" data-l="产品 / 团队 / 币价">' + (board ? axOf(x) : [null,null,null]).map(v => v == null ? '<span class="demo-num demo-faint" title="已过滤不评">—</span>' : '<span class="demo-num">' + v + '</span>').join('') + '</td>'
                    + '<td class="demo-cell" data-l="开发者"><span class="demo-l1" title="' + escH(board ? (x.dev_label || '开发者待确认') : '已过滤·不查开发者') + '">' + escH(board ? (x.dev_label || '开发者待确认') : '已过滤·不查') + '</span><span class="demo-l2">' + xAcctLink(x.handle, '', '@') + '</span></td>'
                    + '<td class="demo-cell demo-nums" data-l="推特注册 / 域名注册 / 发币"><span class="demo-l1 demo-faint">' + (board ? '注册待核' : '已过滤·不查') + '</span><span class="demo-l2">' + escH(dom || noWebTxt) + '</span><span class="demo-l2">' + escH(token) + '</span></td>'
                    + '<td class="demo-cell demo-nums" data-l="讨论真人 / 玩法 / 推文讨论者"><span class="demo-l1 demo-faint">' + escH(disc) + '</span><span class="demo-l2">' + (board ? '玩法待深审' : '已过滤·不深审') + '</span><span class="demo-l2">' + (board ? '推文讨论者待查' : '已过滤·不查') + '</span></td>'
                    + '<td class="demo-cell demo-latest demo-c-latest" data-l="最新推文更新"><span class="demo-l1">' + escH(when) + '</span><span class="demo-l2" title="' + escH(x.text || '') + '">' + escH(x.text || '') + '</span><span class="demo-l2">粉丝 ' + fmtN(x.followers) + ' · 回复 ' + fmtN(x.replies) + ' · 浏览 ' + fmtN(x.views) + '</span></td>'
                    + '<td class="demo-cell demo-src" data-l="来源脚本 · 发现"><span class="demo-l1"><code title="' + escH((x.kw || []).join(' · ')) + '">xkit关键词</code></span><span class="demo-l2">' + escH((x.kw || []).join(' · ') || '关键词待核') + '</span><span class="demo-l2">' + escH(when) + '</span></td>'
                    + '<td class="demo-cell demo-ops" data-l="操作" onclick="event.stopPropagation()"><span class="demo-btn-row">' + (x.url ? '<a class="demo-op" style="display:inline-flex;align-items:center;text-decoration:none" href="' + escH(x.url) + '" target="_blank" rel="noopener">原帖 ↗</a>' : '') + '</span></td></tr>';
                };
                const _ts = x => { const t = Date.parse(String(x.date || '').replace('·', ' ')); return isNaN(t) ? 0 : t; }; const allSorted = all.slice().sort((a, b) => _ts(b) - _ts(a));
                const tblAll = rows => demoTableOpen('xkit') + rows.map(xkitAllRow).join('') + '</tbody></table></div>';
                window._xkitAllRestHtml = allSorted.length > 10 ? tblAll(allSorted.slice(10)) : '';
                body = allRaw === null ? (_xkitAllLoadErr ? '<div class="er-empty er-empty-lg"><p class="text-sm text-rose-300">全量帖加载失败，网络可能不稳。</p><button onclick="xkitSetView(\'all\')" class="mt-3 bg-rose-600 hover:bg-rose-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold">重试加载</button></div>' : '<div class="er-empty er-empty-lg"><p class="text-sm text-gray-300">全量帖加载中…</p><p class="text-xs text-gray-500 mt-1">全量帖单独打包，点开才下载，不拖慢项目库。</p></div>') : allSorted.length === 0 ? '<div class="er-empty">暂无全量条目</div>'
                    : '<div class="text-[11px] text-gray-300 mt-2">全量帖 ' + allSorted.length + ' 条=关键词搜到的全部帖子（含已过滤，原因写在状态列）· 其中进候选 ' + allSorted.filter(x => x.verdict === 'board').length + ' 条、已过滤 ' + allSorted.filter(x => x.verdict !== 'board').length + ' 条（无官网 ' + allSorted.filter(x => !x.website && !x.link_expand_failed && !x.has_link).length + ' 条多为帖内真无链接）· 已过滤帖不查开发者/注册/讨论 · 默认最新10条，其余折叠 · 顶部搜索可查全部</div><div class="mt-2">' + tblAll(allSorted.slice(0, 10)) + '</div>'
                    + (allSorted.length > 10 ? '<button class="er-expand w-full mt-2" onclick="const m=this.nextElementSibling;m.innerHTML=window._xkitAllRestHtml||\'\';m.classList.toggle(\'hidden\');this.textContent=m.classList.contains(\'hidden\')?\'展开其余 ' + (allSorted.length - 10) + ' 条 ▾\':\'收起 ▴\'">展开其余 ' + (allSorted.length - 10) + ' 条 ▾</button><div class="hidden mt-2"></div>' : '');
            }
            const _kwCand = {}, _kwEarly = {};
            projects.forEach(p => (p.kw || []).forEach(w => {
                _kwCand[w] = (_kwCand[w] || 0) + 1;
                if (['精选', '早期区', 'MEME库'].includes(p.zoneLabel)) _kwEarly[w] = (_kwEarly[w] || 0) + 1;
            }));
            const _kwRow = k => {
                const h24 = k.h24 || 0, d3 = k.d3 || 0, cand = _kwCand[k.word] || 0, early = _kwEarly[k.word] || 0;
                const dim = (h24 === 0 && d3 === 0 && cand === 0) ? ' opacity-45' : '';
                const hCls = h24 >= 10 ? 'text-emerald-300 font-bold' : h24 > 0 ? 'text-gray-100' : 'text-gray-600';
                const candHtml = cand > 0
                    ? '<span class="text-[11px] bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded font-semibold">' + cand + ' 个项目' + (early ? ' · 早期 ' + early : '') + '</span>'
                    : '<span class="text-gray-600">0</span>';
                return '<tr class="hover:bg-dark-700/50' + dim + '" data-xkit-kw="1">'
                    + '<td class="py-1.5 px-3 text-xs text-gray-200 break-words min-w-[110px]">' + escH(k.word) + '</td>'
                    + '<td class="py-1.5 px-3 text-xs font-mono text-right ' + hCls + '">' + h24 + '</td>'
                    + '<td class="py-1.5 px-3 text-xs font-mono text-right kw-hide-sm ' + (d3 > 0 ? 'text-gray-300' : 'text-gray-600') + '">' + d3 + '</td>'
                    + '<td class="py-1.5 px-3 text-xs text-right whitespace-nowrap">' + candHtml + '</td>'
                    + '<td class="py-1.5 px-3 text-xs text-gray-500 font-mono text-right whitespace-nowrap kw-hide-sm">' + escH((k.last_run || '').slice(5, 16).replace('T', ' ') || '待核') + '</td></tr>';
            };
            const _kwTiers = [
                ['tier1', '每小时搜', '产出最高的词，每小时一轮', true],
                ['tier2', '每2小时搜', '中等产出，每2小时一轮', false],
                ['tier3', '每3小时搜', '弱词不删，每3小时一轮蹲守', false],
            ];
            const _kwTierHtml = _kwTiers.map(([tier, title, desc, open]) => {
                const list = kw.filter(k => k.tier === tier)
                    .slice().sort((a, b) => (b.h24 || 0) - (a.h24 || 0) || (b.d3 || 0) - (a.d3 || 0));
                if (!list.length) return '';
                const sumH = list.reduce((n, k) => n + (k.h24 || 0), 0);
                const sumC = list.reduce((n, k) => n + (_kwCand[k.word] || 0), 0);
                const lastRun = list.map(k => k.last_run || '').sort().pop() || '';
                const head = '<span class="text-xs font-bold text-white">' + title + '</span>'
                    + ' <span class="text-[11px] text-gray-500">' + list.length + ' 词 · ' + desc
                    + ' · 24h内帖合计 ' + sumH + ' · 库内候选命中 ' + sumC + ' 次'
                    + (lastRun ? ' · 上次运行 ' + escH(lastRun.slice(5, 16).replace('T', ' ')) : '') + '</span>';
                const tbl = '<table class="w-full text-left border-collapse"><thead><tr class="border-b border-gray-800 bg-dark-900/50 text-[11px] font-semibold text-gray-400">'
                    + '<th class="py-1.5 px-3 whitespace-nowrap">关键词</th><th class="py-1.5 px-3 text-right whitespace-nowrap">24h内帖</th>'
                    + '<th class="py-1.5 px-3 text-right whitespace-nowrap kw-hide-sm">3天内帖</th><th class="py-1.5 px-3 text-right whitespace-nowrap">库内候选</th>'
                    + '<th class="py-1.5 px-3 text-right whitespace-nowrap kw-hide-sm">上次运行</th></tr></thead>'
                    + '<tbody class="divide-y divide-gray-800">' + list.map(_kwRow).join('') + '</tbody></table>';
                return open
                    ? '<div class="border-b border-gray-800"><div class="px-3 py-2">' + head + '</div>' + tbl + '</div>'
                    : '<details class="border-b border-gray-800"><summary class="px-3 py-2 cursor-pointer">' + head
                        + ' <span class="text-[11px] text-gray-500">▾ 点开看 ' + list.length + ' 词</span></summary>' + tbl + '</details>';
            }).join('');
            const _kwOther = kw.filter(k => !['tier1', 'tier2', 'tier3'].includes(k.tier));
            return `<div class="flex items-center justify-between flex-wrap gap-x-3 gap-y-2">
                    <div><h2 class="text-xl font-bold text-white">关键词库</h2>
                    <div class="text-[11px] text-gray-500 mt-1">xkit推特关键词搜索 · 关键词+官网才进候选 · 35词分层1/2/3小时 · 更新 ${escH((lib.updated || '').slice(5, 16).replace('T', ' '))} · 项目库只显新项目带官网，老项目在全量帖/老项目库/顶部搜索</div></div>
                    <div class="flex items-center gap-1.5">${tabBtn('projects', '项目库', projects.length)}${tabBtn('all', '全量帖', allCount)}</div>
                </div>
                ${body}
                <div class="bg-dark-800 border border-gray-800 rounded-lg overflow-hidden shadow-lg mt-4">
                    <div class="px-3 py-2 text-xs font-semibold text-gray-300 border-b border-gray-800">词表（${kw.length} 词）· 按搜索频率分三层<span class="font-normal text-gray-500"> · 24h内帖=最近一轮搜到帖子里24小时内发的 · 库内候选=项目库里命中该词的项目 · 绿字=高产</span></div>
                    ${_kwTierHtml}
                    ${_kwOther.length ? '<div class="px-3 py-2 text-[11px] text-gray-500">未分层 ' + _kwOther.length + ' 词：' + _kwOther.map(k => escH(k.word)).join('、') + '</div>' : ''}
                </div>`;
        }

        function _erResetPageFilters(tab) {
            filters.chain = 'all'; filters.uniType = 'all'; filters.premiumClass = 'all'; filters.age = 'all';
            ['risk', 'old'].forEach(function (p) { Object.keys(roFilters[p]).forEach(function (k) { if (k !== 'sort') roFilters[p][k] = 'all'; }); });
            if (tab !== 'search' && tab !== 'alllib' && tab !== 'rules' && filters.q) {
                filters.q = '';
                const inp = document.getElementById('searchInput'); if (inp) inp.value = '';
                const clr = document.getElementById('searchClear'); if (clr) clr.classList.remove('on');
            }
        }
        function _erClearAllFilters() { _erResetPageFilters(currentTab); filters.q = ''; const inp = document.getElementById('searchInput'); if (inp) inp.value = ''; resetPageState(); renderContent(); updateNavBadges(); }
        const _erLibDefs = {
            eqn: { title: '大所上币', url: 'https://board.sheng.hidns.vip/eqn-listing-data.json', file: 'eqn-listing-data.json' },
            vanity: { title: '链上靓号', url: 'https://board.sheng.hidns.vip/vanity-data.json', file: 'vanity-data.json' },
            news: { title: '新闻事件库（已停）', url: 'https://board.sheng.hidns.vip/news-events-data.json', file: 'news-events-data.json' }
        };
        const _erLibState = { eqn: {}, vanity: {}, news: {} }; // {data,error,at,loading}
        const _ER_EQN_PAGE = 10;
        const _erEqnOpen = { spot: false, futures: false, alpha: false, delist: false };
        let _erEqnQuery = '';
        const _erLibEsc = s => (s == null ? '' : String(s)).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        const _erLibShort = a => { a=String(a||''); return a.length>18 ? a.slice(0,8)+'…'+a.slice(-6) : a; };
        const _erLibFmt = ts => ts ? new Date(ts * 1000).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }) : '—';
        function _erLibUsd(v, unknown) { if (v == null || !(Number(v) > 0)) return unknown || '待核'; v = Number(v); if (v >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B'; if (v >= 1e6) return '$' + (v / 1e6).toFixed(2) + 'M'; if (v >= 1e3) return '$' + (v / 1e3).toFixed(1) + 'K'; return v < 1 ? '<$1' : '$' + Math.round(v); }
        function _erLibCount(tab, d) { // 今日待看口径（2026-12-21 PM评审）：存量只在页内，徽章只数今日新信号
            if (!d) return null;
            const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' });
            if (tab === 'eqn') return _erEqnRows(d).filter(x => x.layer === 'spot' && !x.raw.stock && x.announcedTs && new Date(x.announcedTs * 1000).toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' }) === today).length;
            if (tab === 'news') return (d.events || []).filter(e => e.zone === '前向' && !e['排除统计'] && e.event_ts && new Date(e.event_ts * 1000).toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' }) === today).length; // 今N统一北京自然日(2026-12-25):不用counts近24h滚动口径
            return (d.rows || []).filter(o => o.hit_ts && new Date(o.hit_ts * 1000).toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' }) === today).length;
        }
        function _erLibCardify() { document.querySelectorAll('.er-lib table').forEach(tb => { const ths = [...tb.querySelectorAll('thead th')].map(th => th.textContent.trim()); tb.querySelectorAll('tbody tr').forEach(tr => [...tr.children].forEach((td, i) => td.setAttribute('data-label', ths[i] || ''))); }); }
        function _erLibBadges() {
            const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
            [['eqn', 'Eqn'], ['vanity', 'Vanity']] /* 新闻已停徽标停涨20261227 */.forEach(([tab, k]) => {
                const n = _erLibCount(tab, _erLibState[tab].data);
                const v = n == null ? '…' : '今 ' + n; // 徽标统一「今 数字」(2026-12-22 Ava: 今和数字中间空一格)
                set('navBadge' + k, v); set('mBadge' + k, v);
            });
        }
        function _erLibFetch(tab) {
            const st = _erLibState[tab];
            if (st.loading || typeof fetch !== 'function') return;
            st.loading = true;
            fetch(_erLibDefs[tab].url + '?t=' + Date.now(), { cache: 'no-store' })
                .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
                .then(d => { st.data = d; st.error = null; st.at = Date.now(); })
                .catch(err => { st.error = String((err && err.message) || err || '网络错误'); st.at = Date.now(); })
                .then(() => {
                    st.loading = false; _erLibBadges();
                    if (currentTab === tab) {
                        const c = document.getElementById('tabContent');
                        if (c) { c.innerHTML = _erLibRender(tab); _erLibCardify(); }
                    }
                });
        }
        function _erLibEnsure(tab) {
            const st = _erLibState[tab];
            if (!st.data && !st.error) _erLibFetch(tab);
            else if (Date.now() - (st.at || 0) > 55000) _erLibFetch(tab);
        }
        function _erLibInit() {
            Object.keys(_erLibDefs).forEach(_erLibFetch);
            setInterval(() => Object.keys(_erLibDefs).forEach(_erLibFetch), 60000);
        }
        function _erLibCopy(btn) {
            const ca = btn.getAttribute('data-ca') || '';
            if (navigator.clipboard) navigator.clipboard.writeText(ca);
            btn.textContent = '已复制'; setTimeout(() => { btn.textContent = '复制'; }, 1200);
        }
        function _erEqnRerender() {
            const b = document.getElementById('erEqnBody');
            if (b && currentTab === 'eqn' && _erLibState.eqn.data) { b.innerHTML = _erEqnBodyHtml(_erLibState.eqn.data); _erLibCardify(); }
        }
        function _erEqnToggle(key) { _erEqnOpen[key] = !_erEqnOpen[key]; _erEqnRerender(); }
        function _erEqnSearch(el) { _erEqnQuery = String(el.value || '').trim().toLowerCase(); _erEqnRerender(); }
        function _erLibShell(tab, countTxt, note, bodyHtml) {
            const st = _erLibState[tab];
            const errHtml = st.error
                ? '<div class="er-lib-empty">' + _erLibDefs[tab].title + '数据加载失败（' + _erLibEsc(st.error) + '，' + _erLibDefs[tab].file + ' 未取到），不编造条目；'
                  + (st.data ? '下面是上次取到的数据，可能已过期。' : '数据到位后自动显示。')
                  + ' <button class="er-lib-btn" onclick="_erLibFetch(\'' + tab + '\')">重试</button></div>'
                : '';
            return '<div class="er-lib"><h2 class="text-xl font-bold text-white flex items-center flex-wrap gap-x-2 gap-y-1"><span>'
                + _erLibDefs[tab].title + '</span>'
                + '<span class="text-xs bg-dark-700 text-gray-300 px-2 py-0.5 rounded-full border border-gray-700">' + _erLibEsc(countTxt) + '</span></h2>'
                + '<div class="er-lib-note">' + note + '</div>' + errHtml + bodyHtml + '</div>';
        }
        const _erEqnCatZh = { spot: '现货', futures: '合约', alpha: 'Alpha', delisting: '下架', other: '其他' };
        const _erEqnTs = v => { if (v == null || v === '') return null; if (typeof v === 'number') return v > 1e12 ? v / 1000 : v; const t = Date.parse(v); return isNaN(t) ? null : t / 1000; };
        const _erEqnTime = v => { const t = _erEqnTs(v); return t == null ? (v ? String(v) : '—') : _erLibFmt(t); };
        function _erEqnLatency(o) {
            if (o.stock) return '—';
            const sec = o.delay_eqn_to_discovery_s;
            if (sec == null || sec === '') return '待核';
            const n = Number(sec); if (isNaN(n)) return String(sec);
            return n < 90 ? n.toFixed(1) + '秒' : n < 5400 ? (n / 60).toFixed(1) + '分钟' : (n / 3600).toFixed(1) + '小时';
        }
        function _erEqnSnap(o) {
            const mc = o.snapshot_market_cap, liq = o.snapshot_liquidity_usd, pr = o.snapshot_price_usd;
            if (mc == null && liq == null && pr == null) return '待查';
            return '市值' + (mc == null ? '待查' : _erLibUsd(mc, '待查')) + '-流动性' + (liq == null ? '待查' : _erLibUsd(liq, '待查'))
                + (pr == null ? '' : '-价格$' + Number(pr).toPrecision(4));
        }
        function _erEqnPaper(x) {
            const pp = x.pos;
            if (!pp) return x.raw.sim_status === 'bought' ? '已买 $100' : (x.raw.stock ? '—' : '未开仓');
            let out = pp.status === 'closed' ? '已平' : '持仓中';
            if (pp.entry_price != null) out += ' 入场$' + Number(pp.entry_price).toPrecision(4);
            const pnl = pp.status === 'closed' ? pp.pnl : pp.pnl_est;
            if (pnl != null) { const n = Number(pnl); out += ' <span class="' + (n >= 0 ? 'er-lib-pos' : 'er-lib-neg') + '">' + (n >= 0 ? '+$' : '-$') + Math.abs(n).toFixed(2) + '</span>'; }
            return out;
        }
        function _erEqnRows(d) {
            const posByNo = {}, posByCa = {};
            const sim = (d && d.sim) || {};
            [...(sim.open || []), ...(sim.closed || [])].forEach(pp => {
                if (pp.eqn_no != null) posByNo[pp.eqn_no] = pp;
                if (pp.ca) posByCa[String(pp.ca).toLowerCase()] = pp;
            });
            const layerOf = o => (o.category === 'spot' || o.category === 'futures' || o.category === 'alpha') ? o.category
                : (o.category === 'delisting' || o.category === 'other') ? 'delist'
                : o.section === 'spot' ? 'spot' : o.section === 'delisting_other' ? 'delist' : 'futures';
            let src = [];
            if (d && Array.isArray(d.rows) && d.rows.length) src = d.rows;
            else { const sec = (d && d.sections) || {}; src = [...(sec.spot || []), ...(sec.futures_alpha || []), ...(sec.delisting_other || [])]; }
            return src.map(o => { const layer = layerOf(o); return {
                raw: o, layer,
                exchange: o.exchange || '待核',
                symbol: o.ticker || ((o.tickers || []).join('/') || '—'),
                title: o.title_zh || o.title_en || '',
                type: _erEqnCatZh[o.category] || o.category || '',
                announced: o.eqn_time, announcedTs: o.eqn_ts || _erEqnTs(o.eqn_time),
                openText: o.open_time_text || '—',
                ca: o.ca || '', chain: o.chain_id || '',
                status: _erEqnStatus(o),
                url: o.source_url || o.eqn_url || '',
                pos: (o.eqn_no != null && posByNo[o.eqn_no]) || (o.ca && posByCa[String(o.ca).toLowerCase()]) || null
            }; });
        }
        function _erEqnStatus(o) {
            const r = String(o.sim_reason || '');
            const head = r.indexOf('存量基线') === 0 ? ''
                : r.indexOf('非现货不买') === 0 ? '非现货不买'
                : o.sim_status === 'bought' ? '纸面已买' : (o.stock ? '' : '新公告');
            const ca = String(o.ca_status || '');
            const caZh = ca.indexOf('verified') === 0 ? 'CA已核实'
                : ca === 'ambiguous' ? 'CA歧义待核'
                : ca === 'low_liquidity' ? 'CA流动性低'
                : ca.indexOf('conflict') >= 0 ? 'CA冲突待核'
                : ca ? 'CA待核' : '';
            return head + (caZh ? (head ? ' · ' : '') + caZh : '');
        }
        const _erEqnCell = (html, title) => '<div class="er-cell"' + (title ? ' title="' + _erLibEsc(title) + '"' : '') + '>' + html + '</div>';
        function _erEqnTable(rows, cls) {
            if (!rows.length) return '<div class="er-lib-empty">暂无</div>';
            return '<div class="er-lib-wrap er-eqn"><table>'
                + '<colgroup><col style="width:6%"><col style="width:15%"><col style="width:5.5%"><col style="width:9%"><col style="width:6%"><col style="width:20%"><col style="width:13%"><col style="width:12.5%"><col style="width:13%"></colgroup>'
                + '<thead><tr><th>交易所</th><th>币种</th><th>类型</th><th>eqn收录时间</th><th>发现延迟</th><th>开放时间</th><th>快照</th><th>CA</th><th>状态 / 纸面仓</th></tr></thead><tbody>'
                + rows.map(x => {
                    const badge = x.layer === 'spot' ? '<span class="er-lib-badge">现货</span>'
                        : x.layer === 'delist' ? '<span class="er-lib-badge delist">' + _erLibEsc(x.type || '下架') + '</span>'
                        : x.layer === 'alpha' ? '<span class="er-lib-badge alpha">Alpha</span>'
                        : '<span class="er-lib-badge futures">合约</span>';
                    const gmgn = x.ca ? ('https://gmgn.ai/' + (x.chain || (/^0x/i.test(x.ca) ? 'base' : 'sol')) + '/token/' + (/^0x/i.test(x.ca) ? String(x.ca).toLowerCase() : x.ca)) : '';
                    const snap = _erEqnSnap(x.raw);
                    return '<tr class="' + cls + '">'
                        + '<td>' + _erEqnCell(_erLibEsc(x.exchange), x.exchange) + '</td>'
                        + '<td>' + _erEqnCell('<span class="er-lib-sym">' + _erLibEsc(x.symbol) + '</span>'
                            + (x.url ? ' <a href="' + _erLibEsc(x.url) + '" target="_blank" rel="noopener">公告</a>' : '')
                            + (x.title ? '<div class="er-lib-sub">' + _erLibEsc(x.title) + '</div>' : ''), x.symbol + (x.title ? ' ' + x.title : '')) + '</td>'
                        + '<td>' + _erEqnCell(badge) + '</td>'
                        + '<td>' + _erEqnCell(_erLibEsc(_erEqnTime(x.announced))) + '</td>'
                        + '<td>' + _erEqnCell(_erLibEsc(_erEqnLatency(x.raw))) + '</td>'
                        + '<td>' + _erEqnCell(_erLibEsc(x.openText), x.openText) + '</td>'
                        + '<td>' + _erEqnCell(_erLibEsc(snap), snap) + '</td>'
                        + '<td>' + _erEqnCell(x.ca ? '<a href="' + _erLibEsc(gmgn) + '" target="_blank" rel="noopener" class="er-ca" title="' + _erLibEsc(x.ca) + '">' + _erLibEsc(_erLibShort(x.ca)) + '</a>'
                            + (x.chain ? '<div class="er-lib-sub">' + _erLibEsc(x.chain) + '</div>' : '') : '待核', x.ca || '') + '</td>'
                        + '<td>' + _erEqnCell(_erLibEsc(x.status) + (x.status ? '<div class="er-lib-sub">' : '') + _erEqnPaper(x) + (x.status ? '</div>' : ''), x.status) + '</td></tr>';
                }).join('')
                + '</tbody></table></div>';
        }
        const _erEqnMatch = x => !_erEqnQuery
            || [x.exchange, x.symbol, x.title, x.type, x.ca, x.chain, x.status].join(' ').toLowerCase().indexOf(_erEqnQuery) >= 0;
        function _erEqnLayerHtml(key, title, rows, cls) {
            const total = rows.length;
            const shown = _erEqnQuery ? rows : (_erEqnOpen[key] ? rows : rows.slice(0, _ER_EQN_PAGE));
            const foldN = total - _ER_EQN_PAGE;
            let h = '<div class="er-eqn-section" data-layer="' + key + '">'
                + '<div class="er-lib-layer">' + title + (_erEqnQuery ? ' · 命中' + total + '条' : ' · 共' + total + '条')
                + ' <span class="er-lib-sub">eqn收录时间倒序' + (rows.some(x => x.raw.stock) ? ' · 含存量基线（上线前公告，不开纸面仓）' : '') + (_erEqnQuery ? ' · 搜索中不折叠' : '') + '</span></div>'
                + _erEqnTable(shown, cls);
            if (!_erEqnQuery && foldN > 0) h += '<button class="er-eqn-foldbar" data-eqn-fold="' + key + '" onclick="_erEqnToggle(\'' + key + '\')">'
                + (_erEqnOpen[key] ? '收起其余' + foldN + '条' : '其余' + foldN + '条，点击展开') + '</button>';
            return h + '</div>';
        }
        function _erEqnDelistHtml(rows) {
            const total = rows.length;
            if (_erEqnQuery) return '<div class="er-eqn-section" data-layer="delist">'
                + '<div class="er-lib-layer">下架/其他 · 命中' + total + '条 <span class="er-lib-sub">搜索中不折叠</span></div>'
                + _erEqnTable(rows, 'er-lib-delist') + '</div>';
            if (!_erEqnOpen.delist) return '<div class="er-eqn-section" data-layer="delist">'
                + '<button class="er-eqn-foldbar" data-eqn-fold="delist" onclick="_erEqnToggle(\'delist\')">下架/其他 · 共' + total + '条，点击展开</button></div>';
            return '<div class="er-eqn-section" data-layer="delist">'
                + '<div class="er-lib-layer">下架/其他 · 共' + total + '条 <span class="er-lib-sub">eqn收录时间倒序</span></div>'
                + _erEqnTable(rows, 'er-lib-delist')
                + '<button class="er-eqn-foldbar" data-eqn-fold="delist" onclick="_erEqnToggle(\'delist\')">收起下架/其他</button></div>';
        }
        function _erEqnBodyHtml(d) {
            const rows = _erEqnRows(d);
            rows.sort((a, b) => (b.announcedTs || 0) - (a.announcedTs || 0));
            const all = { spot: rows.filter(x => x.layer === 'spot'), futures: rows.filter(x => x.layer === 'futures'),
                          alpha: rows.filter(x => x.layer === 'alpha'), delist: rows.filter(x => x.layer === 'delist') };
            const vis = k => all[k].filter(_erEqnMatch);
            return _erEqnLayerHtml('spot', '①现货', vis('spot'), 'er-lib-spot')
                + _erEqnLayerHtml('futures', '②合约', vis('futures'), '')
                + _erEqnLayerHtml('alpha', '③Alpha', vis('alpha'), '')
                + _erEqnDelistHtml(vis('delist'));
        }
        function _erLibEqn(d) {
            const rows = _erEqnRows(d);
            const n = k => rows.filter(x => x.layer === k).length;
            const sum = (d.sim && d.sim.summary) || {};
            const note = '大交易所上币公告三层：①现货 ②合约 ③Alpha，每层最新10条展开、其余折叠点击展开；下架/其他在页底全折叠。时间为 eqn 收录时间（公告原文时间 eqn 未提供）；发现延迟 = eqn 收录到我们抓到的时间，存量基线不计；快照 = 核实时点市值/流动性/价格；纸面仓只买现货上币且 CA 核实后模拟记录、不下真单。每分钟自动刷新。';
            const cnt = '现货 ' + n('spot') + ' · 合约 ' + n('futures') + ' · Alpha ' + n('alpha') + ' · 下架/其他 ' + n('delist')
                + ' · 纸面持仓 ' + (sum.open_count || 0) + ' · 已平 ' + (sum.closed_count || 0);
            if (!rows.length) return _erLibShell('eqn', cnt, note, '<div class="er-lib-empty">上币数据文件已就绪但暂无条目（eqn-listing-data.json 为空）。</div>');
            const body = '<div class="er-eqn-search"><input id="erEqnSearch" type="search" placeholder="搜索交易所 / 币种 / 标题 / CA（搜索时不折叠）" autocomplete="off" value="' + _erLibEsc(_erEqnQuery) + '" oninput="_erEqnSearch(this)"></div>'
                + '<div id="erEqnBody">' + _erEqnBodyHtml(d) + '</div>';
            return _erLibShell('eqn', cnt, note, body);
        }
        let _erTailsOpen = false;
        function _erTailsToggle() {
            _erTailsOpen = !_erTailsOpen;
            document.querySelectorAll('.er-tail-fold').forEach(el => { el.style.display = _erTailsOpen ? '' : 'none'; });
            const btn = document.querySelector('.er-tails-foldbar');
            if (btn) btn.textContent = _erTailsOpen ? '收起尾号库' : btn.getAttribute('data-label');
        }
        function _erVanityTailsHtml(d) {
            const tails = (d && Array.isArray(d.tails)) ? d.tails.filter(t => t && t.tail) : [];
            if (!tails.length) return '';
            const badge = s => '<span class="er-lib-badge ' + (String(s || '').indexOf('已屏蔽') === 0 ? 'blocked' : 'watch') + '">' + _erLibEsc(s || '观察中') + '</span>';
            const foldN = Math.max(0, tails.length - 5);
            return '<div class="er-lib-layer">尾号库 · 共' + tails.length + '个尾号</div>'
                + '<div class="er-lib-note">已知工厂尾号全量列出（GMGN 上各发射台的固定尾号，如 pump 属 Pump.fun、bags 属 Bags），近7天次数是我们扫到的实测、没出现记 0；新尾号出现≥3次进观察名单，近7天≥10个且币名多种多样自动屏蔽、不算靓号。不同币名显「待核」是存量回填没记币名。默认只展示前5个，其余折叠。</div>'
                + '<div class="er-lib-wrap er-tails"><table>'
                + '<colgroup><col style="width:12%"><col style="width:20%"><col style="width:14%"><col style="width:12%"><col style="width:24%"><col style="width:18%"></colgroup>'
                + '<thead><tr><th>尾号</th><th>平台</th><th>近7天出现</th><th>不同币名</th><th>最常见官网域名</th><th>状态</th></tr></thead><tbody>'
                + tails.map((t, i) => '<tr' + (i >= 5 ? ' class="er-tail-fold"' + (_erTailsOpen ? '' : ' style="display:none"') : '') + '>'
                    + '<td><span class="er-lib-sym">' + _erLibEsc(t.tail) + '</span></td>'
                    + '<td>' + _erLibEsc(t.platform || '待核') + '</td>'
                    + '<td>' + (t.count_7d == null ? '待核' : Number(t.count_7d) + ' 次') + '</td>'
                    + '<td>' + (Number(t.distinct_names) > 0 ? Number(t.distinct_names) + ' 个' : '待核') + '</td>'
                    + '<td>' + (t.top_domain ? _erLibEsc(t.top_domain) + '（' + Number(t.top_domain_count || 0) + '次）' : '—') + '</td>'
                    + '<td>' + badge(t.status) + '</td></tr>').join('')
                + '</tbody></table></div>'
                + (foldN > 0 ? '<button class="er-eqn-foldbar er-tails-foldbar" data-label="展开其余 ' + foldN + ' 个尾号" onclick="_erTailsToggle()">'
                    + (_erTailsOpen ? '收起尾号库' : '展开其余 ' + foldN + ' 个尾号') + '</button>' : '');
        }

        /* AIRIGHT20261221 AI硬实力右列:pending核查中/failed失败待核/无评语待核,都不占额外行;done徽章+结论截断3行,详情列内展开团队/代码/讨论/风险/硬数字/查于(同vanity.html独立页口径) */
        const _erVanityAiOpen = {};
        function _erVanityAiToggle(el) { if (el.dataset.ca) _erVanityAiOpen[el.dataset.ca] = el.open; }
        function _erVanityAiHardText(h) {
            if (h == null || h === '') return '';
            if (typeof h === 'string') return h;
            if (typeof h !== 'object') return String(h);
            const parts = [];
            const w = h.website, g = h.github, tw = h.twitter;
            if (w && typeof w === 'object') parts.push(w.ok ? ('官网可达' + (w.status ? '(' + w.status + ')' : '') + (w.text_len != null ? '·正文' + w.text_len + '字' : '')) : ('官网不可达/待核' + (w.error ? '(' + w.error + ')' : '')));
            if (g && typeof g === 'object') parts.push(g.found ? ('GitHub ' + (Array.isArray(g.repos) ? g.repos.length : 0) + '仓') : ('GitHub未找到' + (g.error ? '(' + g.error + ')' : '')));
            if (tw && typeof tw === 'object') parts.push(tw.found ? ('推特' + (tw.handle ? '@' + String(tw.handle).replace(/^@/, '') : '') + (tw.followers != null ? ' 粉丝' + tw.followers : '') + (tw.joined ? ' 注册' + tw.joined : '')) : ('推特未找到' + (tw.error ? '(' + tw.error + ')' : '')));
            const labels = { website_ok: '官网', telegram: 'TG', docs: '文档', domain_age: '域名龄', followers: '粉丝', stars: 'Star', commits: '提交', discussion: '讨论' };
            Object.keys(h).forEach(k => {
                if (k === 'website' || k === 'github' || k === 'twitter') return;
                let val = h[k]; if (val == null || val === '' || typeof val === 'object') return;
                if (typeof val === 'boolean') val = val ? '有' : '无/待核';
                parts.push((labels[k] || k) + ' ' + val);
            });
            return parts.join(' · ');
        }
        /* AIICON20261222 徽章图标:真新🌱/硬实力证据强✅(github.found且任一仓stars>=20且contributors>=2且twitter.found且followers>=100)可叠加,其余无图标(同vanity.html独立页口径) */
        function _erVanityStrong(o) {
            const h = (o && o.ai_hard && typeof o.ai_hard === 'object') ? o.ai_hard : null;
            const g = h && h.github, tw = h && h.twitter;
            return !!(g && g.found && Array.isArray(g.repos) && g.repos.some(r => r && Number(r.stars) >= 20 && Number(r.contributors) >= 2) && tw && tw.found && Number(tw.followers) >= 100);
        }
        function _erVanityAiIcon(o, pt) {
            let icon = pt === '真新' ? '🌱' : '';
            if (_erVanityStrong(o)) icon += '✅';
            return icon ? icon + ' ' : '';
        }
        /* VANITYFILTER20261222 筛选+折叠状态:全局存,每分钟刷新重渲染不丢 */
        let _erVanityFilter = 'all', _erVanitySrc = 'all', _erVanityFlag = 'all', _erVanityLaunch = 'all', _erVanityOpen = false, _erVanityDetOpen = false, _erVanityPinOpen = false, _erVanityEvmOpen = false;
        function _erVanitySrcOf(o) { const m = String(o.hit || '').match(/↔(官网|符号|币名|推特)/); return m ? m[1] : '其他'; }
        function _erVanityFlagGroup(o) {
            if (o.flag_group) return o.flag_group;
            const dev = o.dev_created_count;
            if ((dev != null && Number(dev) >= 2) || Number(o.logo_dup) > 0) return 'red';
            if (dev != null && Number(dev) === 1 && o.logo_hash) return 'clean';
            return 'unknown';
        }
        function _erVanityPendingTxt(o, kind) { const q = o.pending_info && o.pending_info[kind]; if (!q) return '待核·补查中'; if (q.status === 'terminal' || q.status === 'failed') return '终局·' + (kind === 'snapshot' ? '零交易无价' : '查不到'); return '待核·已查' + (Number(q.attempts) || 0) + '次'; }
        function _erVanityFlagHtml(o) {
            const labels = Array.isArray(o.flag_labels) ? o.flag_labels.slice() : [];
            if (!labels.length) {
                if (o.dev_created_count != null && Number(o.dev_created_count) >= 2) labels.push('Dev发过' + Number(o.dev_created_count) + '个');
                if (Number(o.logo_dup) > 0) labels.push('图重×' + (Number(o.logo_dup) + 1));
            }
            if (labels.length) return '<div><span class="er-vanity-flag">🚩' + _erLibEsc(labels.join(' · ')) + '</span></div>';
            if (_erVanityFlagGroup(o) === 'unknown') return '<div class="er-vanity-flag-unk">红旗' + _erVanityPendingTxt(o, 'flag') + '</div>';
            return '';
        }
        function _erVanityMatch(o) {
            const pt = String(o.ai_play_type || '');
            if (_erVanityFlag !== 'all' && _erVanityFlagGroup(o) !== _erVanityFlag) return false;
            if (_erVanityFilter === 'new' && pt !== '真新') return false;
            if (_erVanityFilter === 'strong' && !_erVanityStrong(o)) return false;
            if (_erVanityFilter === 'improve' && pt !== '改良包装') return false;
            if (_erVanityFilter === 'unknown' && !(pt === '待核' || pt === '')) return false;
            if (_erVanitySrc !== 'all' && _erVanitySrcOf(o) !== _erVanitySrc) return false;
            if (_erVanityLaunch === 'custom' && !o.custom_launchpad) return false;
            if (_erVanityLaunch === 'detector' && !o.detector_source) return false;
            return true;
        }
        function _erVanityRerender() {
            const c = document.getElementById('tabContent');
            if (c && currentTab === 'vanity' && _erLibState.vanity.data) { c.innerHTML = _erLibRender('vanity'); _erLibCardify(); }
        }
        function _erVanitySetFilter(v) { _erVanityFilter = v; _erVanityOpen = false; _erVanityRerender(); }
        function _erVanitySetSrc(v) { _erVanitySrc = v; _erVanityOpen = false; _erVanityRerender(); }
        function _erVanitySetFlag(v) { _erVanityFlag = v; _erVanityOpen = false; _erVanityRerender(); }
        function _erVanitySetLaunch(v) { _erVanityLaunch = v; _erVanityOpen = false; _erVanityRerender(); }
        function _erVanityToggleDetector() { _erVanityDetOpen = !_erVanityDetOpen; _erVanityRerender(); }
        function _erVanityTogglePinned() { _erVanityPinOpen = !_erVanityPinOpen; _erVanityRerender(); }
        function _erVanityToggleEvm() { _erVanityEvmOpen = !_erVanityEvmOpen; _erVanityRerender(); }
        function _erVanityToggleOpen() { _erVanityOpen = !_erVanityOpen; _erVanityRerender(); }
        function _erVanityFiltersHtml(rows) {
            const cnt = f => rows.filter(o => { const keep = _erVanityFilter; _erVanityFilter = f; const r = _erVanityMatch(o); _erVanityFilter = keep; return r; }).length;
            const chip = (cur, val, label, fn) => '<button class="er-vanity-chip' + (cur === val ? ' on' : '') + '" onclick="' + fn + '(\'' + val + '\')">' + label + '</button>';
            const types = [['all', '全部'], ['new', '🌱真新'], ['strong', '✅证据强'], ['improve', '改良包装'], ['unknown', '证据不足']];
            const srcs = [['all', '全部来源'], ['官网', '官网'], ['符号', '符号'], ['币名', '币名'], ['推特', '推特']];
            const srcCnt = v => rows.filter(o => { const keep = _erVanitySrc; _erVanitySrc = v; const r = _erVanityMatch(o); _erVanitySrc = keep; return r; }).length;
            const flagCnt = v => rows.filter(o => { const keep = _erVanityFlag; _erVanityFlag = v; const r = _erVanityMatch(o); _erVanityFlag = keep; return r; }).length;
            const flags = [['all', '全部红旗'], ['clean', '干净'], ['red', '🚩红旗'], ['unknown', '红旗待核']];
            const launchCnt = v => rows.filter(o => { const keep = _erVanityLaunch; _erVanityLaunch = v; const r = _erVanityMatch(o); _erVanityLaunch = keep; return r; }).length;
            const launches = [['all', '全部台'], ['custom', '🚀自定义发射台'], ['detector', '🛰未知发射台']];
            return '<div class="er-vanity-filters"><div class="er-vanity-frow">'
                + types.map(t => chip(_erVanityFilter, t[0], t[1] + ' ' + cnt(t[0]), '_erVanitySetFilter')).join('')
                + '</div><div class="er-vanity-frow">'
                + srcs.map(t => chip(_erVanitySrc, t[0], t[1] + ' ' + srcCnt(t[0]), '_erVanitySetSrc')).join('')
                + '</div><div class="er-vanity-frow">'
                + flags.map(t => chip(_erVanityFlag, t[0], t[1] + ' ' + flagCnt(t[0]), '_erVanitySetFlag')).join('')
                + '</div><div class="er-vanity-frow">'
                + launches.map(t => chip(_erVanityLaunch, t[0], t[1] + ' ' + launchCnt(t[0]), '_erVanitySetLaunch')).join('')
                + '</div></div>';
        }
        /* HARDMETRICS20261222 硬指标13项:优先读后端 hard_metrics{state:yes/no/unknown,value,reason,checked_at},
           缺项按现有字段兜底推导(website/twitter/dev_created_count/logo_dup/mcap/liquidity/holders/platform/hit/ai_hard),不空白不编造 */
        const _ER_VANITY_HM_KEYS = [['website', '官网'], ['website_text', '官网正文'], ['js_bundle', 'JS包'], ['github', 'GitHub'], ['twitter', '推特'], ['dev_count', 'Dev发币数'], ['logo_dup', '图重'], ['domain_age', '域名年龄'], ['mcap', '市值'], ['liquidity', '流动性'], ['holders', '持有者'], ['platform', '平台'], ['tail5', '尾5来源']];
        function _erVanityHmDomain(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return String(u || '').replace(/^https?:\/\//, '').split('/')[0]; } }
        function _erVanityHmBytes(v) { v = Number(v); if (!(v > 0)) return ''; return v >= 1048576 ? (v / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(v / 1024)) + 'KB'; }
        function _erVanityHmValText(key, val) {
            if (val == null || val === '') return '';
            if (typeof val === 'boolean') return val ? '有' : '无';
            if (typeof val === 'object') {
                if (key === 'website') return _erVanityHmDomain(val.url || val.href || '');
                if (key === 'website_text') return val.text_len != null ? Number(val.text_len) + '字' : '';
                if (key === 'js_bundle') { const p = []; if (val.bytes != null) p.push('总' + _erVanityHmBytes(val.bytes)); if (val.main_bytes != null) p.push('主包' + _erVanityHmBytes(val.main_bytes)); if (Array.isArray(val.keywords)) p.push('功能词' + val.keywords.length); return p.join('·'); }
                if (key === 'github') { const repos = Array.isArray(val.repos) ? val.repos : []; const stars = repos.reduce((a, r) => Math.max(a, Number(r && r.stars) || 0), 0); return (val.count != null ? val.count : repos.length) + '仓' + (stars ? '·最高' + stars + '星' : ''); }
                if (key === 'twitter') { const p = []; if (val.handle) p.push('@' + String(val.handle).replace(/^@/, '')); if (val.followers != null) p.push('粉丝' + val.followers); if (val.joined) p.push('注册' + String(val.joined).slice(0, 16)); return p.join(' '); }
                if (key === 'logo_dup') return val.dup != null ? (Number(val.dup) > 0 ? '图重×' + (Number(val.dup) + 1) : '图不重') : '';
                return val.text || val.label || val.name || '';
            }
            if (key === 'website') return _erVanityHmDomain(val);
            if (key === 'website_text') return isNaN(Number(val)) ? String(val) : Number(val) + '字';
            if (key === 'js_bundle') return isNaN(Number(val)) ? String(val) : _erVanityHmBytes(val);
            if (key === 'dev_count') return Number(val) + '个';
            if (key === 'logo_dup') return Number(val) > 0 ? '图重×' + (Number(val) + 1) : '图不重';
            if (key === 'domain_age') return isNaN(Number(val)) ? String(val) : Number(val) + '天';
            if (key === 'mcap' || key === 'liquidity') return isNaN(Number(val)) ? String(val) : _erLibUsd(val);
            if (key === 'twitter') { const s = String(val); if (/^https?:\/\//.test(s)) return '@' + s.replace(/^https?:\/\/(x|twitter)\.com\//, '').split(/[/?]/)[0]; return (s.charAt(0) === '@' || s.indexOf(' ') >= 0) ? s : '@' + s; }
            return String(val);
        }
        function _erVanityHmDerive(o) {
            const h = (o.ai_hard && typeof o.ai_hard === 'object') ? o.ai_hard : {};
            const w = (h.website && typeof h.website === 'object') ? h.website : {};
            const g = (h.github && typeof h.github === 'object') ? h.github : null;
            const tw = (h.twitter && typeof h.twitter === 'object') ? h.twitter : null;
            const done = o.ai_status === 'done';
            const aiWhy = o.ai_status === 'failed' ? '核查失败' : '核查中';
            const site = o.website || w.url || '';
            const out = {};
            const set = (k, state, value, reason) => { out[k] = { state: state, value: value, reason: reason || '' }; };
            if (site) set('website', 'yes', site); else if (done) set('website', 'no', '', '无官网'); else set('website', 'unknown', '', aiWhy);
            if (w.text_len != null) set('website_text', 'yes', w.text_len);
            else if (site && done) set('website_text', 'unknown', '', '正文未抓到');
            else if (!site && done) set('website_text', 'no', '', '无官网');
            else set('website_text', 'unknown', '', aiWhy);
            const js = (w.js && typeof w.js === 'object') ? w.js : null;
            if (js && (js.bytes != null || js.main_bytes != null)) set('js_bundle', 'yes', js);
            else if (site && done) set('js_bundle', 'unknown', '', 'JS包未查');
            else if (!site && done) set('js_bundle', 'no', '', '无官网');
            else set('js_bundle', 'unknown', '', aiWhy);
            if (g && g.found) set('github', 'yes', g);
            else if (g && !g.found) { const err = String(g.error || ''); if (/未挂|未找到/.test(err)) set('github', 'no', '', '官网未挂GitHub'); else set('github', 'unknown', '', err || '未查清'); }
            else set('github', 'unknown', '', done ? '未查' : aiWhy);
            const handle = (tw && tw.handle) || (o.twitter ? String(o.twitter).replace(/^https?:\/\/(x|twitter)\.com\//, '').replace(/^@/, '').split(/[/?]/)[0] : '');
            if (tw && tw.found && tw.followers != null) set('twitter', 'yes', tw);
            else if (handle) set('twitter', 'unknown', { handle: handle, followers: tw ? tw.followers : null }, (tw && tw.error) ? String(tw.error) : '粉丝未查到');
            else if (done) set('twitter', 'no', '', '无推特');
            else set('twitter', 'unknown', '', aiWhy);
            if (o.dev_created_count != null) set('dev_count', 'yes', o.dev_created_count); else set('dev_count', 'unknown', '', '未查');
            if (Number(o.logo_dup) > 0) set('logo_dup', 'yes', o.logo_dup);
            else if (o.logo_hash) set('logo_dup', 'no', 0, '图不重');
            else set('logo_dup', 'unknown', '', o.flag_error ? String(o.flag_error) : '图未比对');
            const da = o.domain_age_days != null ? o.domain_age_days : (h.domain_age != null ? h.domain_age : (w.domain_age_days != null ? w.domain_age_days : w.domain_age));
            if (da != null && da !== '') set('domain_age', 'yes', da);
            else if (!site && done) set('domain_age', 'no', '', '无官网');
            else set('domain_age', 'unknown', '', '未查');
            /* SNAPREASON20261222 快照待核写清原因+异常市值隔离:新盘市值≥$10M却持有者≤5或流动性不到市值万分之一=异常,不显假数字 */
            const snapAgeMin = o.hit_ts ? (Date.now() / 1000 - Number(o.hit_ts)) / 60 : 9999;
            const snapWhy = snapAgeMin < 70 ? '补查中' : '已过补查窗';
            const mcapN = Number(o.mcap), liqN = Number(o.liquidity), holdN = Number(o.holders);
            const mcapAbnormal = mcapN >= 1e7 && ((holdN > 0 && holdN <= 5) || (liqN > 0 && mcapN / liqN > 10000));
            if (mcapAbnormal) set('mcap', 'unknown', o.mcap, '异常市值已隔离' + (holdN > 0 && holdN <= 5 ? '（持有者仅' + holdN + '）' : '（流动性与市值不匹配）'));
            else if (Number(o.entry_mcap) > 0) set('mcap', 'yes', Number(o.entry_mcap));
            else if (o.mcap != null && mcapN > 0) set('mcap', 'yes', o.mcap);
            else set('mcap', 'unknown', '', '补查中');
            if (o.liquidity != null && liqN > 0) set('liquidity', 'yes', o.liquidity);
            else if (Number(o.liq_backfill) > 0) set('liquidity', 'yes', Number(o.liq_backfill));
            else set('liquidity', 'unknown', '', '补查中');
            if (o.holders != null && holdN > 0) set('holders', 'yes', o.holders);
            else if (Number(o.holders_backfill) > 0) set('holders', 'yes', Number(o.holders_backfill));
            else set('holders', 'unknown', '', '补查中');
            if (o.platform) set('platform', 'yes', o.platform); else set('platform', 'unknown', '', '未查');
            if (o.hit) set('tail5', 'yes', String(o.hit).replace(/^尾5:/, '')); else set('tail5', 'unknown', '', '未记');
            return out;
        }
        function _erVanityHardMetrics(o) {
            o = o || {};
            const derived = _erVanityHmDerive(o);
            const hm = (o.hard_metrics && typeof o.hard_metrics === 'object') ? o.hard_metrics : {};
            const out = {};
            _ER_VANITY_HM_KEYS.forEach(pair => {
                const k = pair[0], m = hm[k];
                if (m && typeof m === 'object' && ['yes', 'no', 'unknown'].indexOf(m.state) >= 0) {
                    let value = m.value;
                    if (m.state === 'yes' && !_erVanityHmValText(k, value) && derived[k].state === 'yes') value = derived[k].value;
                    out[k] = { state: m.state, value: value, reason: m.reason || (m.state === 'unknown' ? derived[k].reason : ''), checked_at: m.checked_at };
                } else out[k] = derived[k];
            });
            return out;
        }
        function _erVanityHardMetricsHtml(o) {
            const hm = _erVanityHardMetrics(o);
            const known = _ER_VANITY_HM_KEYS.filter(pair => hm[pair[0]].state !== 'unknown').length;
            const items = _ER_VANITY_HM_KEYS.map(pair => {
                const k = pair[0], m = hm[k], val = _erVanityHmValText(k, m.value);
                let txt;
                if (m.state === 'yes') txt = val || '有';
                else if (m.state === 'no') txt = (val && val !== '无') ? val : '无';
                else txt = /异常/.test(m.reason || '') ? '异常·已隔离' : '待核·' + String(m.reason || '补查中').split(/[（(·]/)[0].slice(0, 10);
                const title = (m.reason || '') + (m.checked_at ? ' 查于' + _erLibFmt(m.checked_at) : '');
                return '<div class="er-vanity-hm-item er-vanity-hm-' + m.state + '"' + (title ? ' title="' + _erLibEsc(title) + '"' : '')
                    + '><span class=er-vanity-hm-dot></span><span class=er-vanity-hm-label>' + pair[1] + '</span> <span class=er-vanity-hm-val>' + _erLibEsc(txt) + '</span></div>';
            }).join('');
            return '<div class=er-vanity-hm><div class=er-vanity-hm-head>硬指标 · 查清 ' + known + '/' + _ER_VANITY_HM_KEYS.length + '</div><div class=er-vanity-hm-grid>' + items + '</div></div>';
        }
        function _erVanityHardSummaryHtml(d, rows) {
            if (!rows || !rows.length) return '';
            const sum = d && d.health && d.health.hard_metrics_summary;
            let pct = null; const unk = {};
            if (sum && typeof sum === 'object') {
                if (sum.overall_complete_pct != null) pct = Number(sum.overall_complete_pct);
                _ER_VANITY_HM_KEYS.forEach(pair => { const s = sum[pair[0]]; if (s && s.unknown != null) unk[pair[0]] = Number(s.unknown); });
            }
            if (pct == null || isNaN(pct) || !Object.keys(unk).length) {
                let known = 0, total = 0; const u2 = {};
                rows.forEach(o => { const hm = _erVanityHardMetrics(o); _ER_VANITY_HM_KEYS.forEach(pair => { total++; if (hm[pair[0]].state === 'unknown') u2[pair[0]] = (u2[pair[0]] || 0) + 1; else known++; }); });
                if (pct == null || isNaN(pct)) pct = total ? known / total * 100 : 0;
                if (!Object.keys(unk).length) Object.keys(u2).forEach(k => { unk[k] = u2[k]; });
            }
            if (pct > 0 && pct <= 1) pct = pct * 100;
            const top = Object.keys(unk).filter(k => unk[k] > 0).sort((a, b) => unk[b] - unk[a]).slice(0, 2)
                .map(k => { const lab = (_ER_VANITY_HM_KEYS.find(pair => pair[0] === k) || [k, k])[1]; return lab + '×' + unk[k]; });
            let snapBad = 0, snapAbnormal = 0;
            rows.forEach(o => { const hm = _erVanityHardMetrics(o); if (['mcap', 'liquidity', 'holders'].some(k => hm[k].state === 'unknown')) snapBad++; if (/异常/.test(hm.mcap.reason || '')) snapAbnormal++; });
            return '<div>硬指标查清率 ' + Math.round(pct) + '%' + (top.length ? ' · 待核最多：' + _erLibEsc(top.join('、')) : ' · 全部查清')
                + ' · 快照待核 ' + snapBad + '条' + (snapAbnormal ? '（异常隔离' + snapAbnormal + '）' : '') + '</div>';
        }
        /* SNAPREASON20261222 快照列:有显值/无写明/待核带原因,异常市值只标异常待核不显假数字 */
        /* SNAPSHOT20261222 快照列一行:补查数值照显,待核/异常只短标,全文悬停+详情 */
        function _erVanitySnapshotHtml(o) {
            const hm = _erVanityHardMetrics(o);
            const part = (label, key, num, backfill) => {
                const m = hm[key];
                const title = _erLibEsc((m.reason || '') + (o.snapshot_source ? ' 来源' + o.snapshot_source : '') + (o.snapshot_delay_sec != null ? ' 延迟' + o.snapshot_delay_sec + '秒' : ''));
                if (/异常/.test(m.reason || '') || o.sim_excluded) return '<span title="' + title + '">' + label + ' 异常·已隔离</span>';
                if (Number(num) > 0) return '<span title="' + title + '">' + label + ' ' + _erLibUsd(num) + (backfill ? '·补查' : '') + '</span>';
                return '<span title="' + title + '">' + label + ' ' + _erVanityPendingTxt(o, 'snapshot') + '</span>';
            };
            const hold = Number(o.holders) > 0 ? o.holders : o.holders_backfill;
            return part('市值', 'mcap', Number(o.entry_mcap) > 0 ? o.entry_mcap : o.mcap, Number(o.entry_mcap) > 0 && o.entry_source !== 'snapshot')
                + ' · ' + part('流动性', 'liquidity', Number(o.liquidity) > 0 ? o.liquidity : o.liq_backfill, !(Number(o.liquidity) > 0))
                + ' · 持有者 ' + (Number(hold) > 0 ? Number(hold) + (Number(o.holders) > 0 ? '' : '·补查') : '待核·补查中');
        }
        function _erVanitySnapBadReason(o) {
            const m = _erVanityHardMetrics(o).mcap;
            return m.state !== 'yes' ? (/异常/.test(m.reason || '') ? '异常隔离' : '入场待核') : '';
        }
        function _erVanityTwReg(o) { const tw = o.ai_hard && o.ai_hard.twitter; if (tw && tw.found && tw.joined) { const d = new Date(tw.joined); if (!isNaN(d) && d.getTime() < Date.now() + 864e5) { const days = Math.max(0, Math.floor((Date.now() - d.getTime()) / 864e5)); return '推特注册 ' + d.toISOString().slice(0, 10) + '（' + days + '天）' + (days > 30 ? '（注册>30天，有CA只看池龄）' : ''); } } if (o.twitter) return '推特注册 待核' + (tw && tw.error ? '（查不到）' : '（核查中）'); return ''; }
        function _erVanityWaitMin(o) { return o.hit_ts ? Math.max(0, Math.round((Date.now() / 1000 - Number(o.hit_ts)) / 60)) : 0; }
        function _erVanityAiHtml(o) {
            const cell = inner => '<td class="er-vanity-ai-cell" data-label="AI硬实力">' + inner + '</td>';
            if (!o) o = {};
            const st = String(o.ai_status || '');
            const hardHas = o.ai_hard && (typeof o.ai_hard === 'string' ? o.ai_hard : Object.keys(o.ai_hard).length);
            const has = st || o.ai_play_type || o.ai_conclusion || o.ai_team || o.ai_code || o.ai_discussion || o.ai_risk || hardHas;
            let inner = '', lines = '';
            if (!has || st === 'pending') { inner = '<span class="er-vanity-ai-pending">核查中…已等' + _erVanityWaitMin(o) + '分钟</span>'; }
            else if (st === 'failed') { inner = '<span class="er-vanity-ai-failed">核查失败</span>'; }
            else {
                const pt = String(o.ai_play_type || '待核'); const ptTxt = pt === '待核' ? '证据不足' : pt;
                const cls = pt === '真新' ? 'new' : pt === '改良包装' ? 'improve' : pt === '复制拼盘' ? 'copy' : 'unknown';
                inner = '<span class="er-vanity-ai-badge ' + cls + '">' + _erLibEsc(_erVanityAiIcon(o, pt) + ptTxt) + '</span>';
                if (o.ai_conclusion) inner += '<div class="er-vanity-ai-conc" title="' + _erLibEsc(o.ai_conclusion) + '">' + _erLibEsc(o.ai_conclusion) + '</div>';
                const hard = _erVanityAiHardText(o.ai_hard);
                lines = [['团队', o.ai_team], ['代码', o.ai_code], ['讨论', o.ai_discussion], ['风险', o.ai_risk], ['硬数字', hard]]
                    .filter(x => x[1]).map(x => '<div><b>' + x[0] + '：</b>' + _erLibEsc(x[1]) + '</div>').join('')
                    + (o.ai_ts ? '<div><b>查于：</b>' + _erLibEsc(_erLibFmt(o.ai_ts)) + '</div>' : '');
            }
            inner += '<details class="er-vanity-ai-detail" data-ca="' + _erLibEsc(o.address || '') + '" ontoggle="_erVanityAiToggle(this)"'
                + (_erVanityAiOpen[o.address] ? ' open' : '')
                + '><summary><span class="er-vanity-ai-more">详情</span><span class="er-vanity-ai-less">收起</span></summary><div class="er-vanity-ai-lines">' + _erVanityHardMetricsHtml(o) + lines + '</div></details>';
            return cell(inner);
        }

        /* TRACK1H20261221 1h最高+模拟$10/注(同vanity.html独立页口径) */
        function _erVanityMoney(v) { if (v == null || isNaN(Number(v))) return '待核'; v = Number(v); return (v >= 0 ? '+$' : '-$') + Math.abs(v).toFixed(2); }
        function _erVanityTrackAbnormal(o) {
            if (o.sim_excluded || o.snapshot_sanity) return true;
            const hold = Number(o.holders) > 0 ? Number(o.holders) : Number(o.holders_backfill);
            const liq = Number(o.liquidity) > 0 ? Number(o.liquidity) : Number(o.liq_backfill);
            return [o.mcap, o.entry_mcap, o.track_high_mcap, o.track_low_mcap].some(v => { v = Number(v); return v >= 1e7 && ((hold > 0 && hold <= 10) || (liq > 0 && v / liq > 1000) || (v >= 1e8 && liq > 0 && liq < 1e5)); });
        }
        function _erVanityTrackHtml(o) {
            const st = String(o.track_status || '');
            if (_erVanityTrackAbnormal(o)) {
                const pre = st === 'tracking' ? '跟踪' : '1h';
                return '<div class="er-vanity-track">' + pre + '最高 异常·已隔离</div><div class="er-vanity-track">' + pre + '最低 异常·已隔离</div><div class="er-vanity-sim">模拟$10 异常市值已隔离（不买·只记账）</div>';
            }
            let high;
            if (o.track_high_mcap != null && Number(o.track_high_mcap) > 0) {
                const mult = (o.track_high_mult != null && Number(o.track_high_mult) > 0) ? Number(o.track_high_mult).toFixed(2) + '倍' : '倍数待核·' + (_erVanitySnapBadReason(o) || '倍数未算');
                const min = (o.track_high_min != null) ? '·' + Math.round(Number(o.track_high_min)) + '分' : '';
                high = (st === 'tracking' ? '跟踪最高 ' : '1h最高 ') + _erLibUsd(o.track_high_mcap) + '（' + mult + min + '）';
            } else if (st === 'tracking') { high = '1h跟踪中…'; }
            else { high = '1h最高 待核·' + (_erVanitySnapBadReason(o) || 'K线未取到'); }
            let low;
            if (o.track_low_mcap != null && Number(o.track_low_mcap) > 0) {
                const pct = (o.track_low_mult != null) ? ((Number(o.track_low_mult) - 1) * 100).toFixed(1) + '%' : '跌幅待核·' + (_erVanitySnapBadReason(o) || '倍数未算');
                const lmin = (o.track_low_min != null) ? '·' + Math.round(Number(o.track_low_min)) + '分' : '';
                low = (st === 'tracking' ? '跟踪最低 ' : '1h最低 ') + _erLibUsd(o.track_low_mcap) + '（' + pct + lmin + '）';
            } else if (st === 'tracking') { low = '1h最低 跟踪中…'; }
            else { low = '1h最低 待核·' + (_erVanitySnapBadReason(o) || 'K线未取到'); }
            const lowHtml = '<div class="er-vanity-track">' + _erLibEsc(low) + '</div>';
            const wickNet = (o.sim_wick_net_pnl != null ? o.sim_wick_net_pnl : o.sim_net_pnl);
            const wickGross = (o.sim_wick_gross_pnl != null ? o.sim_wick_gross_pnl : o.sim_gross_pnl);
            if (wickNet != null && !isNaN(Number(wickNet))) {
                const net = Number(wickNet), gross = Number(wickGross);
                const cls = net > 0 ? 'er-vanity-pos' : (net < 0 ? 'er-vanity-neg' : '');
                const det = o.sim_wick_detail || o.sim_detail;
                const ev = (det && Array.isArray(det.events)) ? det.events.map(e => e.min + '分钟 ' + e.reason + ' ' + Number(e.mult).toFixed(2) + '倍').join('；') : '';
                const sim = '模拟$10 穿价<span class="' + cls + '">' + _erVanityMoney(net) + '</span>';
                let closeHtml;
                if (o.sim_close_net_pnl != null && !isNaN(Number(o.sim_close_net_pnl))) {
                    const cnet = Number(o.sim_close_net_pnl), cgross = Number(o.sim_close_gross_pnl);
                    const ccls = cnet > 0 ? 'er-vanity-pos' : (cnet < 0 ? 'er-vanity-neg' : '');
                    const cev = (o.sim_close_detail && Array.isArray(o.sim_close_detail.events)) ? o.sim_close_detail.events.map(e => e.min + '分钟 ' + e.reason + ' ' + Number(e.mult).toFixed(2) + '倍').join('；') : '';
                    closeHtml = '｜收盘<span class="' + ccls + '" title="' + _erLibEsc(cev) + '">' + _erVanityMoney(cnet) + '</span>';
                } else { closeHtml = '｜收盘待核'; }
                return '<div class="er-vanity-track">' + _erLibEsc(high) + '</div>' + lowHtml + '<div class="er-vanity-sim" title="穿价毛 ' + _erVanityMoney(gross) + '；' + _erLibEsc(ev) + '">' + sim + closeHtml + (st === 'tracking' ? '（浮盈）' : '') + '</div>';
            }
            let gate = String(o.sim_gate || '');
            const _entry = Number(o.entry_mcap) > 0 ? Number(o.entry_mcap) : Number(o.mcap);
            if (Number(o.hit_ts) >= 1797953134 && _entry > 50000) gate = 'skip_mcap50k';
            const sim = gate === 'skip_mcap50k' ? '模拟$10 市值超50K未买（只记账）' : gate === 'skip_red_flag' ? '模拟$10 红旗未买（Dev≥2或图重·只记账）' : gate === 'pending_flag' ? '模拟$10 红旗待核·等补查' : gate === 'skip_flag_unknown' ? '模拟$10 红旗待核终局未买（只买干净组）' : gate === 'skip_holder1' ? '模拟$10 持有者1未买（只记账）' : gate === 'skip_unknown' ? '模拟$10 持有者待核终局未买' : gate === 'pending' ? '模拟$10 持有者待核·等补查' : gate === 'pending_entry' ? '模拟$10 入场市值待核·等补查' : (st === 'tracking') ? '模拟$10双账 跟踪中…' : '模拟$10双账 待核·' + (_erVanitySnapBadReason(o) ? _erVanitySnapBadReason(o) : '');
            return '<div class="er-vanity-track">' + _erLibEsc(high) + '</div>' + lowHtml + '<div class="er-vanity-sim">' + _erLibEsc(sim) + '</div>';
        }

        /* 全量汇总表格(Ava 2026-12-25 11:26):标签头+数值,删重复文案,只改展示 */
        function _erVanitySumMoney(v) { if (v == null || isNaN(Number(v))) return '待核'; const n = Number(v); return '<span class="' + (n > 0 ? 'er-vanity-pos' : n < 0 ? 'er-vanity-neg' : '') + '">' + _erVanityMoney(n) + '</span>'; }
        function _erVanitySumRow(label, g, note) {
            if (!g) return '<tr><td>' + label + '</td><td>待核</td><td>待核</td><td>待核</td><td>待核</td><td>' + (note || '') + '</td></tr>';
            return '<tr><td>' + label + '</td><td>' + (g.finalized != null ? g.finalized : '待核') + (g.count != null && g.count !== g.finalized ? '/' + g.count : '') + '</td><td>' + _erVanitySumMoney(g.wick_net_total) + '</td><td>' + (g.finalized ? (g.wick_wins + '/' + g.finalized) : '0/0') + '</td><td>' + _erVanitySumMoney(g.close_net_total) + '</td><td>' + (note || '') + '</td></tr>';
        }
        function _erVanitySellRows(d, ss) {
            const books = [['GMGN主账', d && d.sim_summary && d.sim_summary.sell_strategies], ['RPC置顶账', ss && ss.rpc_highsim_clean && ss.rpc_highsim_clean.sell_strategies], ['RPC并行账', ss && ss.rpc_sim && ss.rpc_sim.sell_strategies], ['EVM三链账', d && d.evm_highsim && d.evm_highsim.sell_strategies]];
            let out = '';
            books.forEach(([label, obj]) => { if (!obj) return; ['replay', 'forward'].forEach(c => {
                const cells = ['s1', 's2', 's3'].map(k => { const v = (obj[c] || {})[k]; return v ? ('<td>' + _erVanitySumMoney(v.wick_net_total) + ' / ' + _erVanitySumMoney(v.close_net_total) + ' 胜' + v.wick_wins + '/' + v.finalized + '</td>') : '<td>待核</td>'; }).join('');
                out += '<tr><td>' + label + '</td><td>' + (c === 'replay' ? '回放' : '前向') + '</td>' + cells + '</tr>';
            }); });
            return out ? ('<table class="er-vanity-sumtab"><thead><tr><th>三卖法账</th><th>期</th><th>方案一 穿/收</th><th>方案二 穿/收</th><th>方案三 穿/收</th></tr></thead><tbody>' + out + '</tbody></table>') : '';
        }

        function _erVanityHolderRows(d) {
            const hg = (d && d.sim_summary && d.sim_summary.holder_groups) || null;
            if (!hg) return '';
            const ss = (d && d.sim_summary && d.sim_summary.shadow_strategies) || null;
            let out = _erVanitySumRow('持有者闸后买入', hg.post_buy, '持有者1未买=' + (hg.post_skip_holder1 ? hg.post_skip_holder1.count : 0) + ' 待核=' + (hg.post_pending ? hg.post_pending.count : 0) + ' 市值超50K未买=' + (hg.post_skip_mcap50k ? hg.post_skip_mcap50k.count : 0))
                + _erVanitySumRow('影子·持有者≥5（已暂停2026-12-25）', hg.shadow5) + _erVanitySumRow('闸前历史', hg.pre_gate);
            if (ss) {
                out += _erVanitySumRow('影子·硬闸', ss.hard_gate);
                if (ss.tx_min2) out += _erVanitySumRow('影子·第2分钟接力', ss.tx_min2);
                if (ss.clean5) out += _erVanitySumRow('干净+持有者≥5·回放', ss.clean5) + _erVanitySumRow('干净+持有者≥5·前向', ss.clean5.forward);
                if (ss.clean5_mcap5k) out += _erVanitySumRow('干净+持有者≥5+市值&lt;5K·回放', ss.clean5_mcap5k) + _erVanitySumRow('干净+持有者≥5+市值&lt;5K·前向', ss.clean5_mcap5k.forward);
                if (ss.clean83_sim85) out += _erVanitySumRow('⭐高相似干净组·回放', ss.clean83_sim85) + _erVanitySumRow('⭐高相似干净组·前向', ss.clean83_sim85.forward);
                if (ss.clean83_domain7) out += _erVanitySumRow('域名≤7天·回放', ss.clean83_domain7) + _erVanitySumRow('域名≤7天·前向', ss.clean83_domain7.forward);
                if (ss.rpc_highsim_clean) { const r = ss.rpc_highsim_clean;
                    out += _erVanitySumRow('🧪RPC高相似·回放', r.replay) + _erVanitySumRow('🧪RPC高相似·前向', r.forward, '观察=' + (r.watching || 0) + ' 已入场=' + (r.entered || 0) + ' 第0分钟不清仓 穿' + _erVanityMoney(r.no0_wick_net_total) + ' 收' + _erVanityMoney(r.no0_close_net_total)); }
            }
            return out;
        }
        function _erVanityGroupRows(rows, d) {
            let out = '';
            const lg = (d && d.sim_summary && d.sim_summary.late_capture_groups) || null;
            const mig = rows.filter(o => o.late_capture_kind === 'migration');
            const surf = rows.filter(o => o.late_capture_kind === 'late_surface');
            if (mig.length || surf.length || lg) {
                const note = (grp, sel) => '共' + (grp ? grp.count : sel.length) + '条 ' + sel.map(o => _erLibEsc(o.symbol || '待核')).join('/') + (grp && grp.not_bought ? ' 未买=' + grp.not_bought : '');
                out += _erVanitySumRow('⏰迁移晚抓', lg && lg.migration, note(lg && lg.migration, mig));
                out += _erVanitySumRow('⏰老池晚浮现', lg && lg.late_surface, note(lg && lg.late_surface, surf));
            }
            const cg = (d && d.sim_summary && d.sim_summary.custom_launchpad) || null;
            const sel = rows.filter(o => o.custom_launchpad);
            if (sel.length || cg) {
                const by = {}; sel.forEach(o => { const n = o.custom_launchpad_name || '待核'; by[n] = (by[n] || 0) + 1; });
                const dist = Object.keys(by).map(n => _erLibEsc(n) + '=' + by[n]).join(' ');
                out += _erVanitySumRow('🚀自定义发射台', cg, '共' + sel.length + '条 ' + dist + ' ' + sel.map(o => _erLibEsc(o.symbol || '待核')).join('/') + (cg && cg.candidate_count ? ' 蹭台待核=' + cg.candidate_count + ' ' + _erLibEsc((cg.candidate_symbols || []).join('/')) : '') + (cg && cg.not_bought ? ' 未买=' + cg.not_bought : ''));
            }
            return out;
        }
        /* 原卡片样式恢复(Ava 2026-12-25 10:57):卡片不动,内容只留标准+数值 */
        function _erVanityPills(c) {
            const chk = (c.checks || []).find(x => x.label === '真实官网');
            const web = chk ? (chk.state === 'pass' ? '有' : chk.state === 'fail' ? '无' : '待核') : (c.website ? '有' : '无');
            const pill = (st, txt) => '<span class="er-vanity-det-check ' + st + '">' + txt + '</span>';
            const twc = (c.checks || []).find(x => x.label === '有推特');
            const tw = c.twitter_state === 'yes' || (twc && twc.state === 'pass') ? '有' : c.twitter_state === 'no' || (twc && twc.state === 'fail') ? '无' : '待核';
            return pill(web === '有' ? 'pass' : web === '无' ? 'fail' : 'pending', '官网=' + web)
                + ((c.twitter_state || twc) ? pill(tw === '有' ? 'pass' : tw === '无' ? 'fail' : 'pending', '推特=' + tw) : '')
                + pill(c.dev == null ? 'pending' : c.dev === 1 ? 'pass' : 'fail', 'Dev=' + (c.dev == null ? '待核' : c.dev))
                + pill(c.logo_dup == null ? 'pending' : c.logo_dup === 0 ? 'pass' : 'fail', '图重=' + (c.logo_dup == null ? '待核' : c.logo_dup))
                + pill(c.holders == null ? 'pending' : c.holders >= 5 ? 'pass' : 'fail', '持有者=' + (c.holders == null ? '待核' : c.holders))
                + pill(!c.mcap ? 'pending' : c.mcap < 10000 ? 'pass' : 'fail', '市值=' + (c.mcap ? '$' + Math.round(c.mcap).toLocaleString() : '待核'));
        }
        function _erVanityChainLabel(c) { const m = { sol: 'SOL', solana: 'SOL', bsc: 'BSC', bnb: 'BSC', base: 'Base', eth: 'ETH', ethereum: 'ETH' }; const k = String(c.chain_label || c.chain || 'sol').toLowerCase(); return m[k] || String(c.chain_label || c.chain).toUpperCase(); }
        function _erVanityCard(cls, verdict, c, caHref, line2, extra) {
            return '<div class="er-vanity-det-card ' + cls + '">'
                + '<div class="er-vanity-det-head"><span class="er-vanity-chain">' + _erLibEsc(_erVanityChainLabel(c)) + '</span><span class="er-lib-sym">' + _erLibEsc(c.symbol || '符号待核') + '</span>'
                + (c.name && c.name !== c.symbol ? '<span class="er-lib-sub">' + _erLibEsc(c.name) + '</span>' : '')
                + '<span class="er-lib-badge">' + (c.sim != null ? Number(c.sim).toFixed(0) + '%' : '待核') + '</span>'
                + '<span class="er-vanity-det-verdict ' + cls + '">' + verdict + '</span></div>'
                + '<div>CA <a href="' + caHref + '" target="_blank" rel="noopener" class="er-ca" title="' + _erLibEsc(c.mint) + '">' + _erLibEsc(_erLibShort(c.mint)) + '</a>'
                + (c.website ? ' · <a href="' + _erLibEsc(c.website) + '" target="_blank" rel="noopener">官网</a>' : '')
                + (c.twitter ? ' · <a href="' + _erLibEsc(String(c.twitter).startsWith('http') ? c.twitter : 'https://x.com/' + String(c.twitter).replace(/^@/, '')) + '" target="_blank" rel="noopener">推特</a>' : '') + '</div>'
                + (line2 ? '<div class="er-lib-sub">' + line2 + '</div>' : '')
                + (extra || '')
                + '<div class="er-vanity-det-checks">' + _erVanityPills(c) + '</div></div>';
        }
        function _erVanityPinnedHtml(d) {
            const pin = d && d.high_sim_pinned;
            const cards = (pin && Array.isArray(pin.cards)) ? pin.cards : [];
            if (!pin) return '<div class="er-lib-layer">⭐ 置顶高相似干净区</div><div class="er-lib-note">数据待生成。</div>';
            const foldN = Math.max(0, cards.length - 10);
            const cls = c => c.status === 'qualified' ? 'qualified' : c.status === 'rejected' ? 'rejected' : 'pending';
            const vTxt = c => c.status === 'qualified' ? (c.push_state === 'pushed' ? '⭐ 达标·已推' : c.push_state === 'seeded' ? '⭐ 达标·存量' : c.push_state === 'failed' ? '⭐ 达标·重试' : '⭐ 达标') : c.status === 'watching' ? '👀 观察' : c.status === 'pending' ? '待核' : '未过';
            return '<div class="er-lib-layer">⭐ 置顶高相似干净区 · SOL · 共' + pin.total + '张（达标' + pin.qualified + '/观察' + pin.watching + '/待核' + pin.pending + '/未过' + pin.rejected + '）</div>'
                + '<div class="er-lib-note">标准：相似≥85% · 官网=有 · 推特=有 · Dev=1 · 图重=0 · 市值&lt;10K · 持有者≥5达标推TG一次。无推特只观察不推不模拟，待核等查清。存量不回推。</div>'
                + (cards.length ? '<div class="er-vanity-det-cards">' + cards.map((c, i) => '<div' + (i >= 10 && !_erVanityPinOpen ? ' style="display:none"' : '') + '>'
                    + _erVanityCard(cls(c), vTxt(c), c, 'https://gmgn.ai/sol/token/' + _erLibEsc(c.mint),
                        _erLibEsc((c.sources || []).join('+') || '待核') + ((c.platform || c.program) ? ' · ' + _erLibEsc(c.platform || c.program) : '') + ' · ' + _erLibEsc(_erLibFmt(c.first_ts)),
                        c.custom_label ? '<div><span class="er-vanity-pin-src">' + _erLibEsc(c.custom_label) + '</span></div>' : '')
                    + '</div>').join('') + '</div>'
                : '<div class="er-lib-note">暂无卡片。</div>')
                + (foldN > 0 ? '<button class="er-eqn-foldbar" onclick="_erVanityTogglePinned()">' + (_erVanityPinOpen ? '收起' : '展开其余 ' + foldN + ' 张置顶卡片') + '</button>' : '');
        }
        function _erVanityEvmHtml(d) {
            const ev = d && d.evm_highsim;
            if (!ev) return '<div class="er-lib-layer">🌐 EVM三链高相似区（BSC/Base/ETH）</div><div class="er-lib-note">数据待生成。</div>';
            const cards = Array.isArray(ev.cards) ? ev.cards : [];
            const foldN = Math.max(0, cards.length - 10);
            const ch = ev.chains || {};
            const chainLine = ['bsc', 'base', 'eth'].map(k => { const c = ch[k] || {};
                return (c.label || k.toUpperCase()) + ' 扫描' + (c.scanned_gmgn || 0) + ' · ≥85% ' + (c.candidates || 0) + ' · 达标' + (c.qualified || 0); }).join('　');
            const cls = c => c.status === 'qualified' ? 'qualified' : c.status === 'rejected' ? 'rejected' : 'pending';
            const vTxt = c => c.status === 'qualified' ? (c.push_state === 'pushed' ? '⭐ 达标·已推' : c.push_state === 'seeded' ? '⭐ 达标·存量' : '⭐ 达标') : c.status === 'watching' ? '👀 观察' : c.status === 'pending' ? '待核' : c.status === 'stock' ? '存量' : '未过';
            const simTxt = c => { const r = c.sim_result; if (!r) return '模拟=未买';
                if (r.status === 'done') return '模拟$10 穿价' + _erVanityMoney(r.wick_net) + '｜收盘' + _erVanityMoney(r.close_net);
                if (r.status === 'unknown') return '模拟$10 待核'; return '模拟$10 跟踪中'; };
            return '<div class="er-lib-layer">🌐 EVM三链高相似区 · 共' + ev.total + '张（达标' + ev.qualified + '/观察' + ev.watching + '/待核' + ev.pending + '/未过' + ev.rejected + '）· 模拟买' + (ev.sim_buys || 0) + '注</div>'
                + '<div class="er-lib-note">标准同置顶区。' + chainLine + '</div>'
                + (cards.length ? '<div class="er-vanity-det-cards">' + cards.map((c, i) => '<div' + (i >= 10 && !_erVanityEvmOpen ? ' style="display:none"' : '') + '>'
                    + _erVanityCard(cls(c), vTxt(c), c, 'https://gmgn.ai/' + _erLibEsc(c.chain) + '/token/' + _erLibEsc(c.mint),
                        _erLibEsc(c.chain_label || c.chain) + ' · ' + _erLibEsc(simTxt(c)) + ' · ' + _erLibEsc(_erLibFmt(c.first_ts)), '')
                    + '</div>').join('') + '</div>'
                : '<div class="er-lib-note">暂无≥85%卡片，达标0。</div>')
                + (foldN > 0 ? '<button class="er-eqn-foldbar" onclick="_erVanityToggleEvm()">' + (_erVanityEvmOpen ? '收起' : '展开其余 ' + foldN + ' 张卡片') + '</button>' : '');
        }
        function _erVanityDetectorHtml(d) {
            const det = d && d.launchpad_detector;
            const cards = (det && Array.isArray(det.high_sim_cards)) ? det.high_sim_cards : [];
            if (!det || !det.total) return '';
            const q = Number(det.qualified_count || 0), pd = Number(det.pending_count || 0), rj = Number(det.rejected_count || 0);
            const foldN = Math.max(0, cards.length - 10);
            const vTxt = c => c.verdict === 'qualified' ? '⭐ 达标' : c.verdict === 'pending' ? '待核' : '未过';
            return '<div class="er-lib-layer">🛰 未知新发射台探测 · 台' + det.total + '（GMGN未识别' + det.unknown_count + '/已识别' + det.known_count + '）· ≥85%卡' + cards.length + '（达标' + q + '/待核' + pd + '/未过' + rj + '）</div>'
                + '<div class="er-lib-note">标准：官网=有 · Dev=1 · 图重=0 · 持有者≥5 · 市值&lt;10K。不推TG。</div>'
                + (cards.length ? '<div class="er-vanity-det-cards">' + cards.map((c, i) => '<div' + (i >= 10 && !_erVanityDetOpen ? ' style="display:none"' : '') + '>'
                    + _erVanityCard(_erLibEsc(c.verdict || ''), vTxt(c), c, 'https://gmgn.ai/sol/token/' + _erLibEsc(c.mint),
                        '台=' + _erLibEsc(c.launchpad_name || '待核') + ' · ' + _erLibEsc(_erLibFmt(c.t_recv)) + (c.count7d != null ? ' · 发行7天=' + Number(c.count7d) : ''),
                        '<div class="er-lib-sub">' + (c.kind === 'config' ? '平台配置地址·不是币CA：' : c.kind === 'program' ? '程序地址·不是币CA：' : '域名：') + _erLibEsc(_erLibShort(c.config || '')) + '</div>')
                    + '</div>').join('') + '</div>'
                : '<div class="er-lib-note">暂无≥85%卡片。</div>')
                + (foldN > 0 ? '<button class="er-eqn-foldbar" onclick="_erVanityToggleDetector()">' + (_erVanityDetOpen ? '收起' : '展开其余 ' + foldN + ' 张卡片') + '</button>' : '');
        }
function _erVanitySimSummaryHtml(rows, d) {
            const wickOf = o => (o.sim_wick_net_pnl != null ? o.sim_wick_net_pnl : o.sim_net_pnl);
            const done = rows.filter(o => o.track_status === 'done' && wickOf(o) != null && o.sim_close_net_pnl != null);
            const tracking = rows.filter(o => o.track_status === 'tracking').length;
            const sum = (sel, get) => sel.reduce((a, o) => a + Number(get(o) || 0), 0);
            const gOf = sel => ({ finalized: sel.length, wick_net_total: sum(sel, wickOf), wick_wins: sel.filter(o => Number(wickOf(o)) > 0).length, close_net_total: sum(sel, o => o.sim_close_net_pnl) });
            const lowed = rows.filter(o => o.track_low_mult != null);
            const worst = lowed.length ? lowed.reduce((a, o) => Number(o.track_low_mult) < Number(a.track_low_mult) ? o : a) : null;
            let out = _erVanitySumRow('主账双账 $10/注', gOf(done), '跟踪=' + tracking + (worst ? ' 最惨=' + _erLibEsc(worst.symbol || '待核') + ' ' + ((Number(worst.track_low_mult) - 1) * 100).toFixed(1) + '%' : ''));
            const no0 = (d && d.sim_summary && d.sim_summary.no0_parallel) || null;
            if (no0 && no0.wick) out += _erVanitySumRow('第0分钟不清仓', { finalized: no0.wick.finalized, wick_net_total: no0.wick.net_total, wick_wins: no0.wick.wins, close_net_total: no0.close ? no0.close.net_total : null }, no0.close ? '收盘胜' + no0.close.wins + '/' + no0.close.finalized : '');
            out += _erVanityGroupRows(rows, d);
            out += _erVanitySumRow('干净组', gOf(done.filter(o => _erVanityFlagGroup(o) === 'clean')));
            out += _erVanitySumRow('🚩红旗组', gOf(done.filter(o => _erVanityFlagGroup(o) === 'red')));
            out += _erVanityHolderRows(d);
            const ss = (d && d.sim_summary && d.sim_summary.shadow_strategies) || null;
            return '<div class="er-vanity-simsum"><table class="er-vanity-sumtab"><thead><tr><th>汇总</th><th>定版</th><th>穿价</th><th>胜</th><th>收盘</th><th>备注</th></tr></thead><tbody>' + out + '</tbody></table>'
                + _erVanitySellRows(d, ss) + _erVanityHardSummaryHtml(d, rows) + '</div>';
        }
        function _erLibVanity(d) {
            const _vct = o => o.token_created_ts || o.open_ts || o.hit_ts || 0; const rows = (d.rows || []).slice().sort((a, b) => (_vct(b) - _vct(a)) || ((b.hit_ts || 0) - (a.hit_ts || 0)));
            const note = '⭐置顶/EVM/探测卡：相似≥85%+官网+Dev=1+图重=0+市值&lt;10K，持有者≥5达标推TG一次。📋全量区≥60%只落板。未做安全检查。'
                + '<details class="er-vanity-rules"><summary>规则说明</summary><div>GMGN SOL 新交易对里，CA 后 5 位与官网域名段 / 推特名 / 币名 / 符号相似度 ≥60% 的币，命中即进库、按币原始创建时间排序（命中时间次要标注，原始数据不改）。只按尾5相似度进库，未做安全/dev/KOL 检查；命中后异步做 AI 硬实力核查（官网/GitHub/推特硬数字+玩法类型），结果显示在命中行最右侧「AI硬实力」列（徽章+结论摘要，点详情看团队/代码/讨论/风险/硬数字全文），核查中/失败会标明；徽章图标只给值得看的：🌱真新、✅硬实力证据强（GitHub有仓≥20星且≥2贡献者+推特粉丝≥100），可叠加🌱✅，其余（改良包装/复制拼盘/证据不足）无图标纯文字；pump 工厂尾号、域名后缀段不算靓号。市值/流动性/持有者是命中时快照，不是实时价。每条命中跟踪命中后1小时（GMGN 1分钟K线）：快照列下显「1h最高市值（相对快照倍数·第几分钟）」和模拟盈亏——纯纸面$10/注、命中快照价买入、涨2/4/8/16倍每档卖剩余50%、跌回入场价清仓、1小时到期按当时价结算、成本每边3%（净=扣成本，毛=未扣）；判定按分钟内穿价触发：每分钟最高价穿档按档位价卖半、最低价穿入场价按入场价清仓，同分钟高低都触发按开盘方向定序（开盘在入场价上方先判高、下方先判低），分钟内先后是近似、插针可能误触发；同时每条还按1分钟收盘价判定算一份「收盘版」对照（收盘穿档按当时收盘价卖半、收盘跌回入场价按当时收盘价清仓），单条以穿价版为主、收盘版小字对照，汇总行两版并列——双账复盘中，样本攒够再定版用哪种。快照列下还显1h最低市值（相对快照跌幅·第几分钟，看最多亏多少），未满1小时显跟踪中当前最高/最低/浮盈，查不到标待核不编造。红旗两项（2026-12-22起）：命中后异步查 Dev 发币数（GMGN 累计，含命中后又发的）和代币图是否与已进库命中重复（下载 logo 算哈希比对，图重范围限已进库命中），Dev 发过≥2个或图重标🚩红旗，干净组/红旗组模拟账分开汇总供复盘；红旗不拦推不删条目；2026-12-23 21:53起只买干净组：红旗只记账不模拟买入（行内标红旗未买），红旗待核等补查定值再判、补查终局仍待核不买，上板推送不变。持有者闸（2026-12-22 23:03起）：命中快照持有者≥2才模拟买入，=1不买只记账（行内标持有者1未买），持有者待核等补查定值再判，≥5另记影子账观察；市值上限闸（2026-12-22 23:25起）：入场市值>$50K不模拟买入只记账（行内标市值超50K未买）；上板和推送不变，闸前历史账不重写。异常市值隔离行跟踪高低只标异常已隔离不显假数字。影子策略（2026-12-22 23:35起只记账不影响主账/推送/上板）：硬闸影子=持有者≥2+Dev=1+图不重+入场市值$2K–5K四项全满足影子买$10双账同主账；跟随影子已于2026-12-23 21:53停（回放+前向双差，历史账保留）；汇总影子计数含存量回放基线。第0分钟不清仓2026-12-23 21:53起升并列主账观察（汇总与穿价/收盘并列，不替换主账不定版）。符号来源收紧：2026-12-23 21:53起符号相似度60–67%只记账不上板不推送不模拟（符号须≥68%，官网/币名/推特≥60%不变，符号低分但其他来源达标照常进）。命中行「详情」里逐项列硬指标（官网/官网正文/JS包/GitHub/推特/Dev发币数/图重/域名年龄/市值/流动性/持有者/平台/尾5来源）：绿点=有并显值、灰点=确认无、黄点=待核并写原因，汇总行显硬指标查清率与待核最多项。迁移晚抓（2026-12-24起）：命中时币龄（命中-币原始创建时间）&gt;10分钟为晚抓，其中开池-创建&gt;10分钟且池龄≤10分钟标「迁移晚抓」（币老池新），其余标「老池晚浮现」；照常推送、不改买入闸，行内打标，汇总单列两组条数与定版双账（分组账含在主账内，老池&gt;24h子集仍剔除主统计），原始创建时间/快照不动。自定义发射台（2026-12-25起）：GMGN平台标签命中已知自定义台（StonkFun/LetsBonk/Float/Bags/Jupiter Studio/Etchy/SendFun等）、链上验真mint（如BIT）、或官网为该台自有代币页（台域名且链接含自己CA）才行内标「🚀 自定义发射台·台名」，筛选第四行「🚀自定义发射台」只看这类，汇总单列条数/台名分布/定版双账；只填台域名首页算蹭域名待核不标（仿盘多），普通Pump/Meteora/LaunchLab引擎不误标，只展示不改推送/上板/模拟闸。页底「未知新发射台探测」2026-12-25改版：只显未知台出生币尾5相似≥85%的卡片（类似靓号行，低于85%不显示、工厂尾号不算），逐卡筛干净组五项（真实官网+Dev=1+图不重+持有者≥5+入场市值<10K，待核标因；主账<5K不动）；全过标⭐已上看板且主靓号行标「🛰 来源·未知发射台」，待核/未过只留卡片看原因，不重复推TG防刷屏；卡内平台配置/程序地址标清不是币CA，CA点开直达GMGN。干净组再筛选影子（2026-12-25 08:44起只记账不改主闸不推TG）：干净组+持有者≥5、干净组+持有者≥5+入场市值&lt;5K两条，汇总影子行显回放基线与08:44后前向分开，样本翻倍仍正再谈收紧。83注再记一层影子（2026-12-25 08:49起）：其中相似≥85%层命名「高相似干净组」（干净+持有者≥5+市值&lt;5K+相似≥85%）重点跟，汇总单独一行⭐显示；域名≤7天层普通影子行，域名年龄待核不入层；回放与08:49后前向分开，只记账不改主闸。SOL重构（2026-12-25 09:43 Ava拍板）：不限发射台全量筛，RPC为主抓新币、GMGN辅助补漏，顺序RPC抓→相似≥85%→干净组→持有者≥5买入；同mint只记一次只推一次，自定义/未知新台带标记；存量播种不回推；主账口径不动（主模拟闸不变，高相似干净组/干净组再筛选影子市值&lt;5K不变，置顶观察池&lt;10K）。数据每分钟更新。EVM三链（12-25上板）：BSC/Base/ETH同置顶口径，达标推一次、未达标零推、存量不回推，无达标显0。卡片恢复原样式（12-25 10:57），内容只留标准+数值。</div></details>';
            const shown = rows.filter(_erVanityMatch);
            const filtering = _erVanityFilter !== 'all' || _erVanitySrc !== 'all' || _erVanityFlag !== 'all' || _erVanityLaunch !== 'all';
            const cnt = '共 ' + rows.length + ' 条' + (filtering ? ' · 筛选后 ' + shown.length + ' 条' : '') + ' · 数据更新于 ' + _erLibFmt(d.generated_at) + '（北京时间）';
            if (!rows.length) return _erLibShell('vanity', cnt, note, '<div class="er-lib-empty">暂无靓号命中，脚本每 60 秒扫一轮 GMGN SOL 新交易对，有命中自动进库。</div>' + _erVanityTailsHtml(d));
            const social = o => {
                const out = [];
                const tw = o.twitter ? (String(o.twitter).startsWith('http') ? o.twitter : 'https://x.com/' + String(o.twitter).replace(/^@/, '')) : '';
                if (o.website) out.push('<a href="' + _erLibEsc(o.website) + '" target="_blank" rel="noopener">官网</a>');
                if (tw) out.push('<a href="' + _erLibEsc(tw) + '" target="_blank" rel="noopener">推特</a>');
                if (o.telegram) out.push('<a href="' + _erLibEsc(o.telegram) + '" target="_blank" rel="noopener">TG</a>');
                const reg = _erVanityTwReg(o); return (out.length ? out.join(' · ') : '—') + (reg ? '<div>' + _erLibEsc(reg) + '</div>' : '');
            };
            const visRows = _erVanityOpen ? shown : shown.slice(0, 10);
            const foldN = shown.length - 10;
            const emptyHtml = shown.length ? '' : '<div class="er-lib-empty">这个筛选下暂时没有命中，换个筛选看看，或等新命中进来。</div>';
            const body = _erVanityPinnedHtml(d) + _erVanityEvmHtml(d) + '<div class="er-lib-layer">📋 全量区 · 共' + rows.length + '条（≥60%宽进·只落板不推TG）</div>' + _erVanitySimSummaryHtml(rows, d) + _erVanityFiltersHtml(rows) + emptyHtml + (shown.length ? '<div class="er-lib-wrap er-vanity"><table><thead><tr><th>名称</th><th>CA（点开 GMGN）</th><th>尾5命中</th><th>创建时间 / 命中</th><th>命中时快照</th><th>平台 / Dev</th><th>AI硬实力</th></tr></thead><tbody>'
                + visRows.map(o => '<tr>'
                    + '<td data-label="名称"><span class="er-lib-sym">' + _erLibEsc(o.symbol || '—') + '</span>'
                    + (o.name && o.name !== o.symbol ? '<div class="er-lib-sub">' + _erLibEsc(o.name) + '</div>' : '')
                    + (o.note ? '<div class="er-lib-sub">' + _erLibEsc(o.note) + '</div>' : '')
                    + (social(o) !== '—' ? '<div class="er-lib-sub">' + social(o) + '</div>' : '') + '</td>'
                    + '<td data-label="CA"><a href="https://gmgn.ai/sol/token/' + _erLibEsc(o.address) + '" target="_blank" rel="noopener" class="er-ca" title="' + _erLibEsc(o.address) + '">' + _erLibEsc(_erLibShort(o.address)) + '</a>'
                    + '<button class="er-lib-btn" data-ca="' + _erLibEsc(o.address) + '" onclick="_erLibCopy(this)">复制</button></td>'
                    + '<td data-label="尾5命中">' + _erLibEsc(o.hit || '—') + ' <span class="er-lib-badge">' + (o.sim != null ? Number(o.sim).toFixed(0) + '%' : '待核') + '</span></td>'
                    + '<td data-label="创建时间/命中">创建 ' + _erLibEsc(o.token_created_ts ? _erLibFmt(o.token_created_ts) : '待核') + '<div class="er-lib-sub">命中 ' + _erLibEsc(_erLibFmt(o.hit_ts)) + (o.open_ts && o.token_created_ts && Math.abs(o.open_ts - o.token_created_ts) > 3600 ? ' · 开池 ' + _erLibEsc(_erLibFmt(o.open_ts)) : '') + (o.late_capture_label ? '<div><span class="er-vanity-late">⏰ ' + _erLibEsc(o.late_capture_label) + '</span></div>' : '') + '</div></td>'
                    + '<td data-label="命中时快照">' + _erVanitySnapshotHtml(o) + _erVanityTrackHtml(o) + '</td>'
                    + '<td data-label="平台/Dev">' + _erLibEsc(o.platform || '待核') + (o.custom_launchpad_label ? '<div><span class="er-vanity-custom">🚀 ' + _erLibEsc(o.custom_launchpad_label) + '</span></div>' : '') + (o.detector_source ? '<div><span class="er-vanity-det-src">' + _erLibEsc(o.detector_source.label) + (o.detector_source.launchpad_name ? '·' + _erLibEsc(o.detector_source.launchpad_name) : '') + (o.detector_source.verdict === 'qualified' ? ' ⭐' : '') + '</span></div>' : '') + '<div class="er-lib-sub" title="' + _erLibEsc(o.creator || '') + '">Dev ' + (o.creator ? _erLibEsc(_erLibShort(o.creator)) : '待核') + '</div>' + _erVanityFlagHtml(o) + '</td>'
                    + _erVanityAiHtml(o) + '</tr>').join('')
                + '</tbody></table></div>'
                + (foldN > 0 ? '<button class="er-eqn-foldbar" onclick="_erVanityToggleOpen()">' + (_erVanityOpen ? '收起，只看最新10条' : '展开其余 ' + foldN + ' 条') + '</button>' : '')
                : '') + _erVanityTailsHtml(d) + _erVanityDetectorHtml(d);
            return _erLibShell('vanity', cnt, note, body);
        }

        const _erNewsState = { q: '', open: { S: false, A: false, B: false, hist: false }, detail: {} };
        const _ER_NEWS_PAGE = 10;
        const _erNewsFmt = (v, suf) => v == null ? '待核' : v + (suf || '');
        const _erNewsPnl = v => v == null ? '—' : '<span class="' + (v >= 0 ? 'er-lib-pos' : 'er-lib-neg') + '">' + (v >= 0 ? '+' : '') + v + '美元</span>';
        const _erNewsCell = (html, title) => '<div class="er-cell"' + (title ? ' title="' + _erLibEsc(title) + '"' : '') + '>' + html + '</div>';
        function _erNewsDelay(e) {
            const arr = (e.arrivals || []).filter(a => a.delay_s != null);
            let sec = arr.length ? Math.min(...arr.map(a => Number(a.delay_s))) : null;
            if (sec == null && e.discovered_ts && e.event_ts) sec = e.discovered_ts - e.event_ts;
            if (sec == null || isNaN(sec)) return '待核';
            return sec < 90 ? sec.toFixed(1) + '秒' : sec < 5400 ? (sec / 60).toFixed(1) + '分钟' : (sec / 3600).toFixed(1) + '小时';
        }
        function _erNewsVol(e) {
            return e.vol_ratio_5m != null ? e.vol_ratio_5m + '（5分钟）'
                : (e.vol_ratio_15m_replay != null ? e.vol_ratio_15m_replay + '（回放15分钟）' : '待确认');
        }
        function _erNewsSnap(e) {
            const S = e.snapshot || {}, shell = S['壳价值'] || (e.vida || {})['壳价值'] || {};
            const parts = ['入场' + (S['入场参考价'] == null ? '待核' : '$' + Number(S['入场参考价']).toPrecision(5)),
                '市值' + (shell['市值美元'] ? _erLibUsd(shell['市值美元'], '待核') : '待核'),
                '24h量' + (S['24小时成交额美元'] ? _erLibUsd(S['24小时成交额美元'], '待核') : '待核'),
                '价差' + _erNewsFmt(S['价差%'], '%')];
            return parts.join('-');
        }
        function _erNewsPaper(e) {
            const sims = Object.values(e.sim || {});
            if (!sims.length) return '观察不买';
            return sims.map(p => _erLibEsc(p['账本']) + ' ' + _erLibEsc(p['方向']) + ' $' + _erLibEsc(p['本金美元']) + ' ' + _erLibEsc(p['状态'])
                + (p['状态'] === '已平仓' ? ' 净' + _erNewsPnl(p['净盈亏美元']) : ' 计划' + _erLibEsc(p['计划持有分钟']) + '分钟')).join('<br>');
        }
        function _erNewsRow(e) {
            const L = e.labels || {}, V = e.vida || {}, cred = V['可信度'] || {}, shell = V['壳价值'] || {};
            const badgeCls = e.tier === 'S' ? 'newsS' : e.tier === 'A' ? 'newsA' : 'newsB';
            const dirCls = L['方向'] === '利多' ? 'er-lib-pos' : L['方向'] === '利空' ? 'er-lib-neg' : '';
            const arr = [...(e.arrivals || [])].sort((a, b) => (a.discovered_ts || 0) - (b.discovered_ts || 0));
            const first = arr[0] || {};
            const typeTxt = [L['事件类型'], (L['币种'] || '') + '·' + (L['币种类别'] || ''),
                cred['确认层级'] ? '确认:' + cred['确认层级'] : '',
                shell['市值壳价值比'] != null ? '壳比' + (shell['市值壳价值比'] >= 1000 ? (shell['市值壳价值比'] / 1000).toFixed(1) + 'K' : shell['市值壳价值比']) : '',
                V['人物预映射'] ? '人物:' + V['人物预映射']['人物'] + '→' + V['人物预映射']['映射币种'] : '',
                e['扩散'] ? '扩散:' + e['扩散']['首达阶段'] + (e['扩散']['当前阶段'] !== e['扩散']['首达阶段'] ? '→' + e['扩散']['当前阶段'] : '') : '',
                e.btc_lag && e.btc_lag['状态'] === '已触发' ? 'BTC滞后已触发' : ''].filter(Boolean).join(' · ');
            const snap = _erNewsSnap(e);
            const detailOpen = !!_erNewsState.detail[e.id];
            let h = '<tr class="er-news-' + _erLibEsc(e.tier) + (e.zone === '历史回放' ? ' er-news-hist' : '') + '" data-news-row="' + _erLibEsc(e.id) + '">'
                + '<td>' + _erNewsCell('<span class="er-lib-badge ' + badgeCls + '">' + _erLibEsc(e.tier) + '档</span>' + (e['样本标记'] ? '<div class="er-lib-sub" title="' + _erLibEsc(e['样本说明'] || '') + '">⚠' + _erLibEsc(e['样本标记']) + '·不进统计</div>' : '')) + '</td>'
                + '<td>' + _erNewsCell('<span class="er-lib-sym">' + (e.url ? '<a href="' + _erLibEsc(e.url) + '" target="_blank" rel="noopener">' + _erLibEsc(e.title) + '</a>' : _erLibEsc(e.title)) + '</span>'
                    + (e.text && e.text !== e.title ? '<div class="er-lib-sub">' + _erLibEsc(e.text) + '</div>' : ''), e.title) + '</td>'
                + '<td>' + _erNewsCell(_erLibEsc(typeTxt), typeTxt) + '</td>'
                + '<td>' + _erNewsCell(_erLibEsc(_erLibFmt(e.event_ts))) + '</td>'
                + '<td>' + _erNewsCell(_erLibEsc(_erNewsDelay(e))) + '</td>'
                + '<td>' + _erNewsCell('量比' + _erLibEsc(_erNewsVol(e)) + ' <span class="' + dirCls + '">' + _erLibEsc(L['方向'] || '') + '</span>'
                    + '<div class="er-lib-sub">消息前15分' + _erNewsFmt((e.snapshot || {})['消息前15分钟涨跌%'], '%') + (L['点名主体'] ? ' · 点名:' + _erLibEsc(L['点名主体']) : '') + '</div>') + '</td>'
                + '<td>' + _erNewsCell(_erLibEsc(snap), snap) + '</td>'
                + '<td>' + _erNewsCell(_erLibEsc(first.source || '待核') + '<div class="er-lib-sub">到达' + arr.length + '源' + (arr.length > 1 ? ' · ' + arr.slice(1).map(a => _erLibEsc(a.source)).join('/') : '') + '</div>', arr.map(a => a.source).join('/')) + '</td>'
                + '<td>' + _erNewsCell(_erNewsPaper(e) + '<div class="er-lib-sub">' + _erLibEsc(e['归属'] || '') + ' · ' + _erLibEsc(e.status || '') + '</div>'
                    + '<button class="er-lib-btn" data-news-detail="' + _erLibEsc(e.id) + '" onclick="_erNewsDetail(\'' + _erLibEsc(e.id) + '\')">' + (detailOpen ? '收起详情' : '详情') + '</button>') + '</td></tr>';
            if (detailOpen) {
                const arrHtml = arr.map(a => _erLibEsc(a.source) + ' ' + _erLibFmt(a.discovered_ts) + ' 延迟' + _erLibEsc(a.delay_s) + '秒').join('<br>');
                const marks = Object.entries(e.marks || {}).map(([k, v]) => k + ' ' + (v && typeof v === 'object' ? _erNewsFmt(v['涨跌%'], '%') : _erNewsFmt(v, '%'))).join(' · ');
                h += '<tr class="er-news-detail"><td colspan="9"><div class="er-lib-sub">全标签/快照/多源到达 · ' + _erLibEsc(L['分档理由'] || '')
                    + (marks ? ' · 跟踪:' + _erLibEsc(marks) : '') + '</div><div>' + arrHtml + '</div>'
                    + (e.latency ? '<div class="er-lib-sub">分段延迟：上游（事件→源发现）' + _erNewsFmt(e.latency['上游延迟秒'], '秒') + ' · 分类' + _erNewsFmt(e.latency['分类耗时秒'], '秒') + ' · 取价' + _erNewsFmt(e.latency['取价耗时秒'], '秒') + ' · 处理（发现→纸面入场）' + _erNewsFmt(e.latency['处理延迟秒'], '秒') + (e.latency['S策略等待秒'] ? ' · S量比策略等待' + e.latency['S策略等待秒'] + '秒（不计处理）' : '') + ' · 快照补全' + _erNewsFmt(e.latency['快照补全耗时秒'], '秒') + ' · 入场价来源' + _erLibEsc((e.snapshot || {})['入场价来源'] || '存量无') + '</div>' : '<div class="er-lib-sub">分段延迟：存量事件无打点不回填</div>')
                    + '<pre>'
                    + _erLibEsc(JSON.stringify({ 标签: L, 扩散阶段: e['扩散'] || '存量无标签', 快照: e.snapshot, 模拟: e.sim, 关联BTC滞后: e.btc_lag || {}, 关联BTC滞后影子账: e.btc_lag_sim || {}, Vida影子标签: e.vida || '存量无标签不回填', 退场影子账: e.shadow_sim || {} }, null, 1))
                    + '</pre></td></tr>';
            }
            return h;
        }
        function _erNewsTableHtml(rows) {
            if (!rows.length) return '<div class="er-lib-empty">暂无</div>';
            return '<div class="er-lib-wrap er-eqn er-news-tbl"><table>'
                + '<colgroup><col style="width:6%"><col style="width:20%"><col style="width:13%"><col style="width:9%"><col style="width:7%"><col style="width:11%"><col style="width:13%"><col style="width:10%"><col style="width:11%"></colgroup>'
                + '<thead><tr><th>档位</th><th>事件</th><th>类型标签</th><th>事件时间</th><th>发现延迟</th><th>量比与方向</th><th>快照</th><th>来源竞速</th><th>状态 / 纸面仓</th></tr></thead><tbody>'
                + rows.map(_erNewsRow).join('') + '</tbody></table></div>';
        }
        function _erNewsLayerHtml(key, title, rows) {
            const q = _erNewsState.q;
            const total = rows.length;
            const shown = q ? rows : (_erNewsState.open[key] ? rows : rows.slice(0, _ER_NEWS_PAGE));
            const foldN = total - _ER_NEWS_PAGE;
            let h = '<div class="er-news-section" data-layer="' + key + '">'
                + '<div class="er-lib-layer">' + title + (q ? ' · 命中' + total + '条' : ' · 共' + total + '条')
                + ' <span class="er-lib-sub">事件时间倒序' + (q ? ' · 搜索中不折叠' : '') + '</span></div>'
                + _erNewsTableHtml(shown);
            if (!q && foldN > 0) h += '<button class="er-eqn-foldbar" data-news-fold="' + key + '" onclick="_erNewsToggle(\'' + key + '\')">'
                + (_erNewsState.open[key] ? '收起其余' + foldN + '条' : '其余' + foldN + '条，点击展开') + '</button>';
            return h + '</div>';
        }
        function _erNewsHistHtml(rows) {
            const q = _erNewsState.q, total = rows.length;
            if (q) return '<div class="er-news-section" data-layer="hist"><div class="er-lib-layer">历史回放 · 命中' + total + '条 <span class="er-lib-sub">90天回放参照，不混前向证据 · 搜索中不折叠</span></div>'
                + _erNewsTableHtml(rows) + '</div>';
            if (!_erNewsState.open.hist) return '<div class="er-news-section" data-layer="hist">'
                + '<button class="er-eqn-foldbar" data-news-fold="hist" onclick="_erNewsToggle(\'hist\')">历史回放 · 共' + total + '条（90天回放参照，不混前向证据），点击展开</button></div>';
            const shown = rows.slice(0, _ER_NEWS_PAGE), foldN = total - _ER_NEWS_PAGE;
            let h = '<div class="er-news-section" data-layer="hist"><div class="er-lib-layer">历史回放 · 共' + total + '条 <span class="er-lib-sub">事件时间倒序 · 90天回放参照，不混前向证据</span></div>'
                + _erNewsTableHtml(_erNewsState.open.histAll ? rows : shown);
            if (foldN > 0) h += '<button class="er-eqn-foldbar" data-news-fold="histAll" onclick="_erNewsToggle(\'histAll\')">'
                + (_erNewsState.open.histAll ? '收起其余' + foldN + '条' : '其余' + foldN + '条，点击展开') + '</button>';
            h += '<button class="er-eqn-foldbar" data-news-fold="hist" onclick="_erNewsToggle(\'hist\')">收起历史回放</button></div>';
            return h;
        }
        function _erNewsSummaryTable(rows) {
            return '<div class="er-lib-wrap" style="overflow-x:auto"><table><thead><tr>' + rows[0].map(c => '<th>' + c + '</th>').join('') + '</tr></thead><tbody>'
                + rows.slice(1).map(r => '<tr>' + r.map(c => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
        }
        function _erNewsBodyHtml(d) {
            const q = _erNewsState.q.toLowerCase();
            const match = e => !q || ((e.title || '') + ' ' + (e.text || '') + ' ' + ((e.labels || {})['币种'] || '') + ' ' + ((e.labels || {})['事件类型'] || '') + ' ' + e.tier).toLowerCase().includes(q);
            const sortDesc = arr => arr.sort((a, b) => (b.event_ts || 0) - (a.event_ts || 0));
            const fwd = sortDesc((d.events || []).filter(e => e.zone === '前向' && match(e)));
            const hist = sortDesc((d.events || []).filter(e => e.zone === '历史回放' && match(e)));
            const layerOf = e => e.tier === 'S' ? 'S' : e.tier === 'A' ? 'A' : 'B';
            const grp = (name, obj) => '<div class="er-lib-sub"><b>' + name + '</b></div>' + _erNewsSummaryTable([['分组', '样本', '胜率', '中位数', '净盈亏', '去最大赢家'],
                ...Object.entries(obj || {}).map(([k, v]) => [_erLibEsc(k), v['样本'], _erNewsFmt(v['胜率'], '%'), _erNewsFmt(v['中位数美元']), _erNewsPnl(v['净盈亏美元']), _erNewsPnl(v['去最大赢家美元'])])]);
            const R = d.risk || {};
            return _erNewsLayerHtml('S', '①S档', fwd.filter(e => layerOf(e) === 'S'))
                + _erNewsLayerHtml('A', '②A档', fwd.filter(e => layerOf(e) === 'A'))
                + _erNewsLayerHtml('B', '③B档·观察', fwd.filter(e => layerOf(e) === 'B'))
                + _erNewsHistHtml(hist)
                + '<div class="er-news-sec">账本汇总（只认真前向已平仓，首日噪音样本排除）</div>' + _erNewsSummaryTable([['账本', '持仓', '已平', '胜率', '中位数', '净盈亏', '去最大赢家'],
                    ...Object.entries(d.books || {}).map(([k, v]) => [_erLibEsc(k), v['持仓'], v['已平'], _erNewsFmt(v['胜率'], '%'), _erNewsFmt(v['中位数美元']), _erNewsPnl(v['净盈亏美元']), _erNewsPnl(v['去最大赢家美元'])])])
                + '<div class="er-news-sec">关联BTC滞后影子账（具体币利多5分钟涨幅≥3%或量比≥3触发BTC第二腿，与具体币账分开）</div>' + (Object.keys(d.btc_lag_books || {}).length
                    ? _erNewsSummaryTable([['BTC滞后影子账', '持仓', '已平', '胜率', '中位数', '净盈亏', '去最大赢家'],
                        ...Object.entries(d.btc_lag_books).map(([k, v]) => [_erLibEsc(k), v['持仓'], v['已平'], _erNewsFmt(v['胜率'], '%'), _erNewsFmt(v['中位数美元']), _erNewsPnl(v['净盈亏美元']), _erNewsPnl(v['去最大赢家美元'])])])
                    : '<div class="er-lib-empty">暂无BTC滞后触发样本，未触发不硬凑。</div>')
                + '<div class="er-news-sec">退场影子账（Vida四套+官方回应退场，与主账同入场，只影子对比）</div>' + (Object.keys(d.shadow_books || {}).length
                    ? _erNewsSummaryTable([['影子退场账', '持仓', '已平', '胜率', '中位数', '净盈亏', '去最大赢家'],
                        ...Object.entries(d.shadow_books).map(([k, v]) => [_erLibEsc(k), v['持仓'], v['已平'], _erNewsFmt(v['胜率'], '%'), _erNewsFmt(v['中位数美元']), _erNewsPnl(v['净盈亏美元']), _erNewsPnl(v['去最大赢家美元'])])])
                    : '<div class="er-lib-empty">暂无影子样本，新事件开仓时同步开五套退场影子，存量不回填。</div>')
                + '<div class="er-news-sec">风险记账（只记账不拦主账）</div>' + _erNewsSummaryTable([['今日已平净盈亏', '今日已平注数', '累计净盈亏', '累计最大回撤', '当前持仓', '每注计划最大亏损'],
                    [_erNewsPnl(R['今日已平仓净盈亏美元']), R['今日已平仓注数'] == null ? '—' : R['今日已平仓注数'], _erNewsPnl(R['累计纸面净盈亏美元']), _erNewsFmt(R['累计最大回撤美元'], '美元'), R['当前持仓注数'] == null ? '—' : R['当前持仓注数'], _erNewsFmt(R['每注计划最大亏损美元'], '美元')]])
                + '<div class="er-news-sec">信号源竞速（谁先到）</div>' + _erNewsSummaryTable([['来源', '到达', '首到', '独有事件', '发现延迟中位', '错误'],
                    ...Object.entries(d.sources || {}).map(([k, v]) => [_erLibEsc(k), v['到达'], v['首到'], v['独有事件'], _erNewsFmt(v['发现延迟中位秒'], '秒'), v['错误']])])
                + '<div class="er-news-sec">分段延迟（按源，上游=事件→源发现，处理=发现→纸面入场）</div>' + (Object.keys(d.latency_by_source || {}).length
                    ? _erNewsSummaryTable([['来源', '样本', '上游中位', '上游P90', '处理中位', '处理P90'],
                        ...Object.entries(d.latency_by_source).map(([k, v]) => [_erLibEsc(k), v['样本'], _erNewsFmt(v['上游延迟中位秒'], '秒'), _erNewsFmt(v['上游延迟P90秒'], '秒'), _erNewsFmt(v['处理延迟中位秒'], '秒'), _erNewsFmt(v['处理延迟P90秒'], '秒')])])
                    : '<div class="er-lib-empty">暂无分段样本，新事件起打点。</div>')
                + '<div class="er-news-sec">排除计数（只计数不建事件，样本可查）</div>' + _erNewsSummaryTable([['类目', '计数'], ...Object.entries(d.excluded || {}).map(([k, v]) => [_erLibEsc(k), v])])
                + ((d.excluded_detail || []).length ? '<div class="er-lib-sub">' + d.excluded_detail.slice(-10).map(x => _erLibEsc(x['类目']) + ' · ' + _erLibEsc(x['来源']) + ' · ' + _erLibEsc(x['标题'])).join('<br>') + '</div>' : '')
                + '<div class="er-news-sec">复盘分组（前向已平仓，首日噪音样本不进）</div>' + grp('按档位', d.by_tier) + grp('按类型', d.by_type) + grp('按量比', d.by_vol) + grp('按方向', d.by_direction)
                + grp('按确认层级', d.by_credibility) + grp('按壳价值分组', d.by_shell)
                + grp('按扩散首达阶段', d.by_diffusion_first) + grp('按扩散当前阶段', d.by_diffusion_current);
        }
        function _erNewsRerender() {
            const b = document.getElementById('erNewsBody');
            if (b && currentTab === 'news' && _erLibState.news.data) { b.innerHTML = _erNewsBodyHtml(_erLibState.news.data); _erLibCardify(); }
        }
        function _erNewsToggle(key) { _erNewsState.open[key] = !_erNewsState.open[key]; _erNewsRerender(); }
        function _erNewsDetail(id) { _erNewsState.detail[id] = !_erNewsState.detail[id]; _erNewsRerender(); }
        function _erNewsSearch(el) { _erNewsState.q = String(el.value || '').trim(); _erNewsRerender(); }
        function _erLibNews(d) {
            const c = d.counts || {};
            const openN = Object.values(d.books || {}).reduce((a, v) => a + (v['持仓'] || 0), 0);
            const cnt = '今日真前向 ' + (c['今日真前向'] == null ? (c['今日前向'] == null ? '…' : c['今日前向']) : c['今日真前向']) + ' · 前向 ' + (c['前向事件'] == null ? '…' : c['前向事件']) + '（含首日噪音样本 ' + (c['首日噪音样本'] == null ? 0 : c['首日噪音样本']) + '，不进统计）'
                + ' · S档 ' + (c['S档'] == null ? '…' : c['S档']) + ' · A档 ' + (c['A档'] == null ? '…' : c['A档'])
                + ' · B档·观察 ' + (c['B档'] == null ? '…' : c['B档']) + ' · 历史回放 ' + (c['历史回放'] == null ? '…' : c['历史回放'])
                + ' · 纸面持仓 ' + openN;
            const note = '突发事件三层：①S档 ②A档 ③B档·观察，每层最新10条展开、其余折叠点击展开；历史回放90天60条在页底全折叠。事件时间倒序（北京时间）；发现延迟=首源到达-事件时间；快照=事件那刻入场价/市值/24h量/价差，查不到标待核不回填；纸面仓纯模拟不下真单，新闻默认不推TG；大所上币归属大所账不重复买；左栏今N只数今日真前向，首日噪音样本不计；无关噪音只计数不建事件；稳定币不做方向单。更新 '
                + _erLibFmt(d.generated_at) + ' · 规则 ' + _erLibEsc(d.rule_version || '待核') + ' · 每分钟自动刷新。';
            const body = '<div class="er-eqn-search"><input id="erNewsSearch" type="search" placeholder="搜索标题 / 币种 / 类型（搜索时不折叠）" autocomplete="off" value="' + _erLibEsc(_erNewsState.q) + '" oninput="_erNewsSearch(this)"></div>'
                + '<div id="erNewsBody">' + _erNewsBodyHtml(d) + '</div>';
            return _erLibShell('news', cnt, note, body);
        }
        function _erLibRender(tab) {
            const st = _erLibState[tab];
            if (!st.data) {
                const msg = st.error ? '' : '<div class="er-lib-empty">' + _erLibDefs[tab].title + '数据加载中…</div>';
                return _erLibShell(tab, '加载中', '数据：' + _erLibDefs[tab].file + '，每 60 秒刷新。', msg);
            }
            if (tab === 'eqn') return _erLibEqn(st.data);
            if (tab === 'news') return _erLibNews(st.data);
            return _erLibVanity(st.data);
        }


        let _erLazyLast = 0;
        function _erLazyRefresh(tab) {
            if (!['home','projects','tokens','raw','risk','old','alllib','watchlist','track','search','grok','xkitlib','chaindeploy','mobai','sources','rules','ai','status'].includes(tab)) return;
            const _now = Date.now();
            if (_now - _erLazyLast < 3000) return;
            _erLazyLast = _now;
            if (window.__erAutoUpdate) window.__erAutoUpdate.check(true);
        }
        function switchTab(tab) {
            if (tab === 'official') tab = 'projects'; // 官方号已并入早期项目库，旧入口/存档转早期库不白屏
            if (tab === 'vanity') _erVanityOpen = false; // FOLD1020261222 进靓号页默认最新10条,展开不残留
            if (tab !== currentTab) _erResetPageFilters(tab);
            _seenEnter(tab);
            currentTab = tab;
            expandedTokenId = null;
            expandedProjectId = null;
            resetPageState();
            try { localStorage.setItem('er_tab', tab); } catch (e) {}
            const mcaEl = document.getElementById('mainContentArea'); if (mcaEl) mcaEl.scrollTop = 0; window.scrollTo(0, 0);

            ['home', 'projects', 'tokens', 'meme', 'risk', 'old', 'alllib', 'raw', 'watchlist', 'sources', 'rules', 'ai', 'mobai', 'grok', 'chaindeploy', 'xkitlib', 'gmgnws', 'eqn', 'vanity', 'news', 'track', 'status'].forEach(t => {
                const el = document.getElementById(`nav-${t}`);
                if (el) {
                    if (t === tab) {
                        el.className = "flex items-center space-x-3 px-3 py-2.5 rounded-lg text-sm font-medium bg-indigo-600 text-white transition-colors";
                    } else {
                        el.className = "flex items-center space-x-3 px-3 py-2.5 rounded-lg text-sm font-medium text-gray-400 hover:bg-dark-700 hover:text-white transition-colors";
                    }
                }
            });

            if (_erNeedsShards(tab).length) { _erEnsureTabShards(tab); } else { renderContent(); }
            _erLazyRefresh(tab);
            closeDrawer();
            syncTabbar(tab);
            updateSeenDots();
        }

        function rulesGo(id) {
            const el = document.getElementById(id);
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }

        function riskSignalLabel(t) { const r = (t.riskSignals || [])[0] || ''; if (t.reviewScore != null && t.reviewScore < 50 && (r === '正常' || r === '风控正常')) return ''; return r; }

        function structHtml(st, fallback) {
            if (!st || (!st.what && !(st.gates || []).length && !st.gates_text)) return fallback || '';
            const mark = { '通过': '<span class="text-emerald-300 font-mono">✓通过</span>', '不通过': '<span class="text-rose-300 font-mono">✗不通过</span>', '待核': '<span class="text-gray-400 font-mono">？待核</span>' };
            const gates = (st.gates || []).length
                ? st.gates.map((g, i) => `<div class="text-[11px] leading-snug">${i + 1}. ${escH(g.n)} ${mark[g.r] || escH(g.r)}${g.e ? '<span class="text-gray-400">：' + escH(g.e) + '</span>' : ''}</div>`).join('')
                : `<div class="text-[11px] leading-snug text-gray-300">${escH(st.gates_text || '—')}</div>`;
            const play = st.play || {};
            return `<div class="text-[11px] leading-relaxed space-y-1">
                <div><span class="text-gray-500 font-semibold">它是什么</span> <span class="text-gray-200">${escH(st.what || '待核')}</span></div>
                <div><span class="text-gray-500 font-semibold">拦截逐项</span>${gates}</div>
                <div><span class="text-gray-500 font-semibold">玩法判断</span> <span class="font-semibold ${play.t === '全新' ? 'text-emerald-300' : play.t === '复制' ? 'text-rose-300' : 'text-gray-200'}">${escH(play.t || '待核')}</span>${play.why ? '<span class="text-gray-400">：' + escH(play.why) + '</span>' : ''}</div>
                <div><span class="text-gray-500 font-semibold">结论排序</span> <span class="font-semibold text-gray-100">${escH(st.rank || '')}</span>${st.conclusion ? '<span class="text-gray-300">：' + escH(st.conclusion) + '</span>' : ''}</div>
            </div>`;
        }
        function reviewCellHtml(x, fallback, compact, score, item) {
            const head = `<span class="text-[10px] text-slate-300/90 font-mono font-semibold">AI 首评 </span>`;
            const tint = scoreTint(score);
            let rev;
            if (x && x.reviewed) {
                const r = x.result || '';
                const bad = r.startsWith('存疑') && score != null && score >= 60; // 只有复评推翻才红字加粗
                const labCls = reviewToneCls(r, score);
                const cls = bad ? 'text-gray-100 font-bold' : 'text-gray-300';
                rev = (compact && r.startsWith('复评通过'))
                    ? `<div class="text-[10px] font-mono" title="${escH(r)}"><span class="text-emerald-300 font-semibold">AI 复评 · ✓ 通过</span><span class="text-gray-500">${x.count > 1 ? ' · 第' + x.count + '次' : ''}</span></div>`
                    : `<div class="line-clamp-2 break-words" title="${escH(r)}"><span class="text-[10px] font-mono"><span class="${labCls} font-semibold">AI 复评</span><span class="text-gray-500"> · ${shortDT(x.at || '')}${x.count > 1 ? ' · 第' + x.count + '次' : ''} </span></span><span class="text-[11px] leading-snug ${cls}">${escH(r)}</span></div>`;
            } else if (x && x.entered) {
                const _ageH = (Date.now() - new Date(String(x.entered).replace(' ', 'T') + ':00+08:00').getTime()) / 3600000;
                rev = `<div class="line-clamp-2 break-words"><span class="text-[10px] text-gray-500 font-mono">AI 复评 · 待复评 </span><span class="text-[11px] text-gray-500">进区 ${shortDT(x.entered)}，${_ageH >= 1 ? '已到期排队复评中' : '满 1 小时后审'}</span></div>`;
            } else {
                rev = `<div class="text-[10px] text-gray-600 font-mono">AI 复评 · 暂无</div>`;
            }
            return `<div class="rounded-md border px-2 py-1.5 ${tint}"><div class="line-clamp-3 break-words">${head}${fallback}</div><div class="mt-1 pt-1 border-t border-gray-800/70">${rev}</div>${item ? caDiscussLine(item) : ''}</div>`;
        }


        const demoEvidenceOpen = {};
        function demoDateOnly(v){ const m=String(v||'').match(/\d{4}-\d{2}-\d{2}/); if(!m) return ''; const d=Date.parse(m[0]+'T00:00:00+08:00'); if(!isFinite(d)) return ''; const days=Math.floor((Date.now()-d)/86400000); return (Number(m[0].slice(0,4))>=1990&&days>=-1)?m[0]:''; } // 日期合法闸:未来/非法显待核(2026-12-23)
        function demoDT(v){ const s=String(v||''); const m=s.match(/(\d{4})-(\d{2})-(\d{2})[ T](\d{2}:\d{2})/); return m?(m[2]+'-'+m[3]+' '+m[4]):(demoDateOnly(s)?demoDateOnly(s).slice(5):''); }
        function demoHandle(x){ const om=(x&&x.officialMonitor)||{}; const cr=(x&&x.cred)||{}; const cx=cr.x||{};
            let h=((cr.verify&&cr.verify.identity_verified)?(cr.verify.official_x||cr.official_x||''):'')||om.handle||(cr.x_verified?(cx.handle||cr.official_x||''):'')||'';
            if(!h && x && x.x){ const m=String(x.x).match(/(?:x\.com|twitter\.com)\/@?([A-Za-z0-9_]+)/); if(m) h=m[1]; }
            if(!h && x && x.xLink){ const m=String(x.xLink).match(/(?:x\.com|twitter\.com)\/@?([A-Za-z0-9_]+)/); if(m) h=m[1]; }
            return String(h||'').replace(/^@/,''); }
        function demoPlay(x){ const first=((x.reviewStruct||{}).play||{}); const re=(((x.review||{}).struct||{}).play||{}); const nr=x.noveltyReview||{};
            const deep={'真新玩法重点跟':'真新','改良包装':'改良包装','复制蹭概念':'复制'};
            if(deep[nr.verdict]) return {t:deep[nr.verdict],why:nr.new_what||nr.summary||''};
            if(re.t) return {t:re.t,why:re.why||''};
            if(first.t) return {t:first.t,why:first.why||''};
            return {t:'待核',why:''}; }
        function demoStatus(x,kind,opts){ const d=decideOf(x);
            if(opts.risk) return {t:'高风险',c:'demo-bad'};
            if(opts.old) return {t:'老项目',c:''};
            if(decideState(x)==='精选') return {t:'精选',c:'demo-good'};
            const c=(d&&d.labels&&d.labels.conclusion)||x.conclusion||'';
            if(/等发币|等开盘/.test(c)) return {t:'等开盘',c:'demo-wait'};
            if(/等主网/.test(c)||/测试网/.test(String(x.stage||''))) return {t:'等主网',c:'demo-wait'};
            if(d&&d.labels&&d.labels.entryGate&&d.labels.entryGate.pending) return {t:'待评估',c:'demo-wait'};
            if(x.reviewScore==null) return {t:'待评分',c:'demo-wait'};
            if(x.reviewScore<60) return {t:'先观察',c:'demo-wait'};
            return {t:'可看',c:'demo-good'}; }
        function demoDev(x){ const cr=x.cred||{}; const dc=String(cr.dev_class||'');
            if(!x.cred) return {t:'待核',c:'',sub:'还没查清公开不公开'};
            if(/实名|公开/.test(dc)&&!/匿名/.test(dc)) return {t:dc,c:'demo-good',sub:''};
            if(/匿名/.test(dc)) return {t:dc,c:'demo-wait',sub:/社区/.test(String(cr.social_class||''))?'有真实社区':''};
            return {t:dc||'待核',c:'demo-wait',sub:''}; }
        function demoDiscuss(x){ const d=decideOf(x); const v=d?d.discuss.stable:null;
            if(v==null){ const pre=d&&d.discuss?d.discuss.preAuthors:null;
                if(pre!=null) return {t:pre+' 人',c:pre>=5?'demo-good':pre===0?'demo-bad':'demo-orange'};
                return {t:'待查',c:'demo-faint'}; }
            return {t:v+' 人',c:v>=5?'demo-good':v===0?'demo-bad':'demo-orange'}; }
        function demoWhaleTxt(x){ let w=x.whale; if((!w||!w.tier)&&x.whaleTier&&!String(x.whaleTier).startsWith('?')) w={tier:x.whaleTier};
            if(w&&w.tier){ const dt=w.dtier||(['大庄','中庄','小庄','弱痕迹','灰色'].includes(w.tier)?w.tier:w.tier==='无庄'?'无匹配':'小庄'); return dt; }
            return whaleWhyTxt((x.whaleWhy)||(x.whaleTier&&String(x.whaleTier).startsWith('?')?x.whaleTier.slice(1):''))||((x.ca||x.caFull)?'查询中':'未发币（无CA）'); }
        function demoLatest(x){ const om=x.officialMonitor||{}; const handle=demoHandle(x);
            const change=String(om.recentChange||'').trim();
            const hasChange=!!change&&!/^(无|最近无变化|无变化)$/.test(change);
            if(om.lastPollOkAt) return {l1:demoDT(om.lastPollOkAt)+' 查',l2:hasChange?change:(om.officialCa?'简介已挂 CA':'简介无 CA · 无变化'),change:hasChange||!!om.officialCa};
            const d=x.caDiscuss;
            if(d&&d.checked_at) return {l1:demoDT(d.checked_at)+' 查',l2:handle?'简介/置顶无变化记录':'官方号待核',change:false};
            if(!handle) return {l1:'无官方号',l2:'查不了 · 先确认官方号',change:false,wait:true};
            return {l1:'待核',l2:'还没查到更新记录',change:false,wait:true}; }
        function timeStatusHtml(x){ const ts=(x&&x.timeStatus)||{}; const miss=ts.missing||x.timeMissing||[];
            const cell=(lab,val,key)=>'<span class="'+(miss.includes(key)?'demo-bad':'')+'">'+lab+' '+(val?escH(String(val).slice(0,16)):'<b>缺</b>')+'</span>';
            return cell('推特注册',ts.twitter_registered_at||x.twitterRegisteredAt,'twitter_registered_at')
              +' · '+cell('域名注册',ts.domain_registered_at||x.domainRegisteredAt,'domain_registered_at')
              +' · '+cell('最近抓取',ts.last_radar_fetch_at||x.lastRadarFetchAt,'last_radar_fetch_at')
              +((ts.last_radar_fetch_status||x.lastRadarFetchStatus)==='first_seen_only'?'（仅首次发现）':'')
              +((x.grokNoWebsite||ts.grok_no_website)?' · <span class="demo-wait">Grok无官网</span>':''); }
        function demoEvidence(kind,x,opts){ const ev=[]; const play=demoPlay(x);
            ev.push(['三个时间',timeStatusHtml(x)]);
            if(play.why) ev.push(['判'+play.t+'理由',escH(play.why)]);
            const nr=x.noveltyReview||{};
            if(nr.vs_existing) ev.push(['与已有差在哪',escH(nr.vs_existing)]);
            if((x.mentionCount||0)>1) ev.push(['出现次数','×'+x.mentionCount+(Object.keys(x.mentionBy||{}).length?'（'+Object.keys(x.mentionBy).map(k=>escH(k)+'×'+x.mentionBy[k]).join(' · ')+'）':'')]);
            const ca=x.caFull||x.ca||'';
            if(ca) ev.push(['合约地址','<code>'+escH(ca)+'</code>'+(x.caSource?' · '+escH(x.caSource):'')]);
            const r=x.review||{};
            if(r.reviewed&&r.result) ev.push(['复评查过',(r.at?escH(demoDT(r.at))+' 查：':'')+escH(r.result)]);
            else if(r.no_review) ev.push(['复评','不复盘 · '+escH(r.no_review)]);
            const d=x.caDiscuss;
            if(d&&d.status==='ok'){ const posts=d.stable_posts!=null?d.stable_posts:(d.human_posts||0);
                ev.push(['讨论帖数',posts+' 帖'+discussDevSeg(d).replace(/^ · /,' · ')+(d.checked_at?' · 查于 '+escH(demoDT(d.checked_at)):'')]); }
            if(opts.risk){ const reasons=(kind==='token'?riskReasons(x):projectRiskReasons(x)).filter(Boolean);
                if(reasons.length) ev.push(['高风险原因',reasons.map(escH).join(' · ')]); }
            if(x.sameCaPeers&&x.sameCaPeers.length) ev.push(['同CA其它条',x.sameCaPeers.length+' 条'+(x.sameCaPushHold?' · '+escH(x.sameCaPushHold):'')]);
            if(opts.folded&&opts.folded.length) ev.push(['同根域名子条',opts.folded.map(q=>escH(String(q.website||'').replace(/^https?:\/\//,'').split('/')[0])+'·AI'+(q.reviewScore!=null?q.reviewScore:'待评')).join(' · ')]);
            if(x.sourceUrl) ev.push(['来源原文','<a href="'+safeHref(x.sourceUrl)+'" target="_blank" rel="noopener" onclick="event.stopPropagation()">'+escH(x.sourceLabel||'原文')+' ↗</a>'+(x.author?' · 作者 '+escH(x.author):'')]);
            if(kind==='token'&&(x.holders||x.top10Holders)) ev.push(['持仓',(x.holders?'持有人 '+escH(x.holders):'')+(x.top10Holders?' · 前10 '+escH(x.top10Holders):'')]);
            const _d=decideOf(x);
            if(_d&&_d.premium&&_d.premium.block) ev.push(['精选卡点',escH(_d.premium.block)]);
            const _mkt=(_d&&_d.labels&&_d.labels.marketing)||x.marketing_label||'';
            if(_mkt) ev.push(['营销嫌疑',escH(_mkt)]);
            if(_d&&_d.labels&&_d.labels.observeReason) ev.push(['观察原因',escH(_d.labels.observeReason)]);
            if(x.smNet&&x.smNet.net_usd!=null) ev.push(['聪明钱','60分钟'+(x.smNet.net_usd<0?'净卖出':x.smNet.net_usd>0?'净买入':'买卖持平')+' '+escH(fmtUsdSm(Math.abs(x.smNet.net_usd)))]);
            else if(x.smartmoney&&x.smartmoney.makers!=null) ev.push(['聪明钱','聪明钱×'+x.smartmoney.makers+' 集中买入']);
            if(x.siteMonitor&&x.siteMonitor.watching) ev.push(['官网监控','官网监控中'+(x.siteMonitor.lastSeenAt?' · 上次检查 '+escH(demoDT(x.siteMonitor.lastSeenAt)):'')]);
            if(kind==='token') ev.push(['首判',escH(firstJudgeTxt(x))]);
            return ev; }
        function demoHeadHtml(kind){ const isCA=kind==='ca'; const isChain=kind==='chain';
            const c7=isCA?'<span>市值</span><span>流动性</span><span>开池</span>':'<span>推特注册</span><span>域名注册</span><span>发币</span>';
            const c8=isCA?'<span>讨论真人</span><span>庄</span><span>dev 发币</span>':isChain?'<span>讨论真人</span><span>玩法</span><span>庄 · 资金</span>':kind==='xkit'?'<span>讨论真人</span><span>玩法</span><span>推文讨论者</span>':'<span>讨论真人</span><span>玩法</span>';
            return '<thead><tr class="demo-head-row">'
            +'<th><span>项目 '+(isCA?'':'↗官网')+'</span><span>'+(isCA?'GMGN · 官方号':'官方号')+'</span></th>'
            +'<th><span>状态</span><span>分类</span></th>'
            +'<th><span>简介</span><span>简评 · 结论</span></th>'
            +'<th><span>AI 首评</span><span>复评</span></th>'
            +'<th class="demo-h-scores"><span>产品</span><span>团队</span><span>币价</span></th>'
            +'<th><span>开发者</span><span>公开账号</span></th>'
            +'<th>'+c7+'</th><th>'+c8+'</th>'
            +(isChain?'<th><span>最新链上更新</span><span>最近调用 · 升级权限</span></th>':'<th><span>最新推文更新</span><span>简介 / 置顶 / 新推文变化</span></th>')
            +'<th><span>来源脚本</span><span>发现</span></th>'
            +'<th><span>操作</span></th></tr></thead>'; }
        function demoTableOpen(kind){ return '<div class="bg-dark-800 border border-gray-800 rounded-lg demo-wrap shadow-lg"><table class="demo-table" data-demo-table="1">'+demoHeadHtml(kind)+'<tbody>'; }
        function demoMoveRow(btn,kind,id,to){ const list=kind==='token'?tokensData:projectsData; const it=list.find(q=>String(q.id)===String(id)); if(!it) return;
            const key=kind+':'+id;
            if(to==='risk'){ clearManualZone(kind,id,'risk'); manualRiskMap[key]={name:symName(it)||id,at:mmdd_hhmm(new Date()),prevState:it.state||''}; saveJSON('er_manual_risk_v1',manualRiskMap); it.manualRisk=true; it.manualOld=false; }
            else { clearManualZone(kind,id,'old'); manualOldMap[key]={name:symName(it)||id,at:mmdd_hhmm(new Date()),prevState:it.state||''}; saveJSON('er_manual_old_v1',manualOldMap); it.manualOld=true; it.manualRisk=false; }
            it.manualKeep=false; if(it.state==='精选') it.state='观察';
            const row=btn.closest('.demo-row'); if(row){ row.classList.add('demo-moved'); const t=row.querySelector('.demo-moved-text'); if(t) t.textContent='已移到'+(to==='risk'?'高风险':'老项目'); }
            updateNavBadges(); toast('已移到'+(to==='risk'?'高风险':'老项目')+'，可撤销；也可在系统设置移回'); }
        function demoUndoRow(btn,kind,id){ const key=kind+':'+id; const prev=(manualRiskMap[key]||manualOldMap[key]||{}).prevState;
            delete manualRiskMap[key]; delete manualOldMap[key];
            saveJSON('er_manual_risk_v1',manualRiskMap); saveJSON('er_manual_old_v1',manualOldMap);
            const list=kind==='token'?tokensData:projectsData; const it=list.find(q=>String(q.id)===String(id));
            if(it){ it.manualRisk=false; it.manualOld=false; if(prev) it.state=prev; }
            const row=btn.closest('.demo-row'); if(row) row.classList.remove('demo-moved');
            updateNavBadges(); toast('已撤销移区'); }
        function toggleDemoEvidence(btn,key){ const open=!demoEvidenceOpen[key]; demoEvidenceOpen[key]=open;
            btn.setAttribute('aria-expanded',open?'true':'false');
            const row=btn.closest('.demo-row'); const ev=row?row.nextElementSibling:null;
            if(ev&&ev.classList.contains('demo-ev-row')) ev.style.display=open?'':'none'; }
        function officialPendingLabel(x){ const cr=(x&&x.cred)||{}; const v=cr.verify||{}; const basis=String(cr.basis||v.basis||''); const ageH=(Date.now()-Date.parse(String(x.firstSeen||'').replace(' ','T')+'+08:00'))/36e5;
            if(v.status==='verified_reg_pending'||cr.pending_reg) return '已互证·注册日待查';
            if(ageH>72 && !cr.x_verified && !v.identity_verified) return '超3天停查·观察';
            if(/预算用完/.test(basis)) return '还没查到·排队';
            if(/失败待重试|抓取失败/.test(basis)) return '抓取失败·重试';
            if(v.candidate_x||cr.candidate_x) return '候选未互证';
            if(v.status==='no_candidate') return '查过·官网无官方号';
            if(v.status==='pending'||cr.pending) return '还没查到·排队';
            return '官方号待核'; }
        function demoRowHtml(kind,x,opts){ opts=opts||{}; const isT=kind==='token'; const plain=!!(opts.risk||opts.old);
            const web=isT?(x.web||''):(x.website||''); const handle=demoHandle(x);
            const name=symName(x)||'待核';
            const nameHtml=web?'<a href="'+safeHref(web)+'" target="_blank" rel="noopener" onclick="event.stopPropagation()" title="'+escH(web)+'">'+escH(name)+' <span class="demo-faint">↗</span></a>':'<span title="'+escH(name)+'">'+escH(name)+'</span>';
            const gm=isT?gmgnLink(x):(x.ca?gmgnLink(x):'');
            const links=[isT&&x.chain?escH(x.chain):'',gm?'<a href="'+safeHref(gm)+'" target="_blank" rel="noopener" onclick="event.stopPropagation()">GMGN ↗</a>':'',(()=>{const _v=((x.cred||{}).verify)||{};const _ver=(x.officialMonitor||{}).identityStatus==='已验真'||(x.cred||{}).x_verified||_v.identity_verified;const _cand=_v.candidate_x||(x.cred||{}).candidate_x||'';if(!isT&&!_ver)return '<span class="demo-wait">'+officialPendingLabel(x)+(_cand?' · 候选号 @'+escH(_cand):'')+'</span>';return handle?'<a href="https://x.com/'+escH(handle)+'" target="_blank" rel="noopener" onclick="event.stopPropagation()">@'+escH(handle)+'</a>':'<span class="demo-wait">'+officialPendingLabel(x)+'</span>';})()].filter(Boolean).join(' · ');
            const st=demoStatus(x,kind,opts); const _dl=(decideOf(x)||{}).labels||{}; const _extra=(_dl.mintPrelaunch?'<span class="demo-l3 demo-wait">mint已生成·未开池等上线</span>':'')+(_dl.nft?'<span class="demo-l3 '+(_dl.nft.status==='issued'?'demo-good':_dl.nft.status==='unissued'?'demo-wait':'')+'" title="'+escH('NFT独立标记·不等于发币'+(_dl.nft.supply?' · 供应'+_dl.nft.supply:'')+(_dl.nft.price?' · '+_dl.nft.price:'')+(_dl.nft.evidence?' · '+_dl.nft.evidence:''))+'">'+escH(_dl.nft.label)+'</span>':'')+(_dl.devIdentity?'<span class="demo-l3">开发者'+escH(_dl.devIdentity)+'</span>':'')+(x.grokNoWebsite?'<span class="demo-l3 demo-wait">Grok无官网</span>':'');
            const cat=isT?catNorm(x.category):projTypeTxt(x);
            const intro=isT?(x.summary||x.reviewSitePurpose||''):(x.reviewSitePurpose||x.summary||'');
            const concl=staleUnscored(x,isT?isRiskToken(x):isRiskProject(x))?STALE_UNSCORED:(x.reviewComment||x.aiAnalysis||'');
            const rev=reviewShort(x);
            const revCls=/通过|坐实/.test(rev.lab)?'demo-good':/推翻/.test(rev.lab)?'demo-bad':/存疑|确认不碰/.test(rev.lab)?'demo-wait':'demo-faint';
            const ax=axOf(x); const axVals=ax.filter(v=>v!=null); const axLow=axVals.length?Math.min.apply(null,axVals):null;
            const axHtml=ax.map((v,i)=>{ if(v==null) return '<span class="demo-num demo-faint" title="'+(['产品','团队','币价'][i]+'待核')+'">—</span>';
                const low=axLow!=null&&v===axLow&&v<50;
                return '<span class="demo-num '+(low?'demo-low':v>=60?'demo-good':'demo-bad')+'" title="'+(['产品','团队','币价'][i]+v+(low?' · 短板轴':''))+'">'+v+'</span>'; }).join('');
            const dev=demoDev(x); const disc=demoDiscuss(x); const play=demoPlay(x); const latest=demoLatest(x);
            let c7='',c8='';
            if(isT||x.ca||opts.caCols){ const open=demoDT(x.openAt||x.tokenLaunchedAt||'');
                c7='<span class="demo-l1">'+(x.mcap&&x.mcap!=='—'?escH(x.mcap):'<span class="demo-faint">—</span>')+'</span>'
                  +'<span class="demo-l2">'+(x.liquidity&&x.liquidity!=='—'?escH(x.liquidity):'—')+'</span>'
                  +'<span class="demo-l3">'+(open?escH(open):(x.ageH!==''&&x.ageH!=null?escH(poolAgeTxt(x)):'待核'))+'</span>';
                c8='<span class="demo-l1 demo-disc '+disc.c+'">'+disc.t+'</span><span class="demo-l2">'+escH(demoWhaleTxt(x))+'</span>'
                  +'<span class="demo-l3">'+(x.dev!==''&&x.dev!=null?escH(x.dev)+' 个':'待核')+'</span>';
            } else { const om=x.officialMonitor||{}; const cr=x.cred||{}; const cx=cr.x||{};
                let reg=demoDateOnly(x.twitterRegisteredAt||''); if(!reg) reg=om.identityStatus==='已验真'?demoDateOnly(om.registered||''):''; if(!reg&&cr.x_verified) reg=demoDateOnly(cx.joined||'');
                const xuReg=reg?'':demoDateOnly((cr.x_unverified||{}).joined||'');
                const domReg=demoDateOnly(x.domainRegisteredAt||'')||((x.createdBasis&&/域名/.test(x.createdBasis))?demoDateOnly(x.createdAt||''):'');
                c7='<span class="demo-l1 '+(reg?'':'demo-bad')+'" title="'+(xuReg?'候选/作者号注册'+xuReg+'，未互链验真非官方号不判老':'推特注册时间缺')+'">'+(reg||(((cr.verify||{}).identity_verified)?'已验真·注册待重试':x.grokNoWebsite?'Grok无官网':officialPendingLabel(x)))+'</span>'
                  +'<span class="demo-l2 '+(domReg?'':'demo-bad')+'" title="'+(domReg?'域名注册 '+domReg:'域名注册时间缺')+'">'+(domReg||(x.domainAgeDays!=null&&x.domainAgeDays!==''?'域名 '+escH(String(x.domainAgeDays))+' 天':(x.grokNoWebsite?'Grok无官网':'待核')))+'</span>'
                  +'<span class="demo-l3">'+escH(x.tokenLabel||(x.ca||x.tokenLaunched?'已发':x.projectCaStatus==='mainnet_no_ca'?'主网币·无CA':x.projectCaStatus==='pending'?'CA待核':/未发/.test(x.projectCaLabel||'')?'未发':'发币待核'))+'</span>';
                c8='<span class="demo-l1 demo-disc '+disc.c+'">'+disc.t+'</span><span class="demo-l2 '+(play.t==='真新'?'demo-good':play.t==='复制'?'demo-bad':'')+'">'+escH(play.t)+'</span>';
            }
            const srcTxt=isT?(x.src||'待核'):(x.sources||'待核');
            const found=demoDT(isT?x.discoveredTime:x.firstSeen);
            const ev=demoEvidence(kind,x,opts); const evKey=kind+':'+x.id; const evOpen=!!demoEvidenceOpen[evKey];
            const pushed=x.pushPremium?'精选已推':(x.pushEarly&&x.pushEarly!=='seeded'?'已推':'');
            const onclick=opts.drawer?(isT?'openTokenDetail('+jsArg(x.id)+')':'openProjectDetail('+jsArg(x.id)+')'):(isT?'toggleTokenInline('+jsArg(x.id)+')':'toggleProjectInline('+jsArg(x.id)+')');
            const row='<tr data-er-anchor="'+kind+':'+escH(x.id)+'" class="demo-row'+(plain?' demo-plain':'')+'" onclick="'+onclick+'">'
            +'<td class="demo-cell" data-l="项目"><div class="demo-name">'+nameHtml+' '+starIcon(kind,x.id)+'</div><div class="demo-links">'+links+'</div></td>'
            +'<td class="demo-cell" data-l="状态 · 分类"><span class="demo-status '+st.c+'" title="'+escH(st.t)+'">'+escH(st.t)+'</span>'+_extra+'<span class="demo-cat" title="'+escH(cat)+'">'+escH(cat)+'</span>'+(pushed?'<span class="demo-l3 demo-good">'+pushed+'</span>':'')+'</td>'
            +'<td class="demo-cell demo-c-intro" data-l="简介 · 简评"><div class="demo-intro" title="'+escH(intro)+'">'+escH(intro||'简介待核')+'</div><div class="demo-concl" title="'+escH(concl)+'">'+escH(concl||'简评待生成')+'</div></td>'
            +'<td class="demo-cell demo-ai" data-l="AI 首评 · 复评">'+(x.reviewScore!=null?'<span class="demo-num '+(x.reviewScore>=60?'demo-good':'demo-bad')+'">'+x.reviewScore+'</span>':'<span class="demo-l1 demo-faint">待评</span>')+'<span class="demo-l2 '+revCls+'" title="'+escH(rev.title||'')+'">'+escH(rev.lab==='✓通过'?'✓ 通过':rev.lab)+'</span>'+(x.reviewModelDowngraded?'<span class="demo-l3 demo-wait">降级分</span>':'')+'</td>'
            +'<td class="demo-cell demo-scores" data-l="产品 / 团队 / 币价">'+axHtml+'</td>'
            +'<td class="demo-cell" data-l="开发者"><span class="demo-l1" title="'+escH(dev.t)+'"><span class="demo-dot '+dev.c+'"></span>'+escH(dev.t)+'</span>'+(dev.sub?'<span class="demo-l2">'+escH(dev.sub)+'</span>':'')+'</td>'
            +'<td class="demo-cell demo-nums" data-l="'+(isT||x.ca||opts.caCols?'市值 / 流动性 / 开池':'推特注册 / 域名注册 / 发币')+'">'+c7+'</td>'
            +'<td class="demo-cell demo-nums" data-l="'+(isT||x.ca||opts.caCols?'讨论真人 / 庄 / dev 发币':'讨论真人 · 玩法')+'">'+c8+'</td>'
            +'<td class="demo-cell demo-latest demo-c-latest'+(latest.change?' demo-change':'')+'" data-l="最新推文更新"><span class="demo-l1 '+(latest.wait?'demo-wait':'')+'">'+escH(latest.l1)+'</span><span class="demo-l2" title="'+escH(latest.l2)+'">'+escH(latest.l2)+'</span></td>'
            +'<td class="demo-cell demo-src" data-l="来源脚本 · 发现"><span class="demo-l1"><code title="'+escH(srcTxt)+'">'+escH(srcTxt)+'</code></span><span class="demo-l2">'+escH(found||'待核')+'</span><span class="demo-l3 '+(((x.timeMissing||[]).includes('last_radar_fetch_at'))?'demo-bad':'')+'" title="最近一次雷达抓取'+(x.lastRadarFetchStatus==='first_seen_only'?'（仅首次发现时间）':'')+'">抓取 '+escH(demoDT(x.lastRadarFetchAt||'')||'缺')+'</span></td>'
            +'<td class="demo-cell demo-ops" data-l="操作" onclick="event.stopPropagation()"><span class="demo-btn-row">'
            +'<button class="demo-op" onclick="demoMoveRow(this,'+jsArg(kind)+','+jsArg(x.id)+',\'old\')">移到老项目</button>'
            +'<button class="demo-op demo-to-risk" onclick="demoMoveRow(this,'+jsArg(kind)+','+jsArg(x.id)+',\'risk\')">移到高风险</button></span>'
            +(ev.length?'<button class="demo-ev-btn" aria-expanded="'+(evOpen?'true':'false')+'" onclick="toggleDemoEvidence(this,'+jsArg(evKey)+')">证据 '+(evOpen?'▴':'▾')+'</button>':'')
            +'<span class="demo-moved-tag"><span class="demo-moved-text"></span><button onclick="demoUndoRow(this,'+jsArg(kind)+','+jsArg(x.id)+')">撤销</button></span></td></tr>';
            const evRow=ev.length?'<tr class="demo-ev-row" style="display:'+(evOpen?'':'none')+'"><td colspan="11"><div class="demo-ev-body">'
                +ev.map(e=>'<div class="demo-ev"><span class="demo-k">'+escH(e[0])+'</span><span>'+e[1]+'</span></div>').join('')
                +'</div></td></tr>':'';
            return row+evRow; }

        function caRowHtml(t, index, opts) { return demoRowHtml('token', t, Object.assign({drawer:true}, opts||{})); }
        function projRowHtml(p, index, opts) { return demoRowHtml('project', p, Object.assign({drawer:true}, opts||{})); }

        function chainBoardItem(e){ if(!e||e.boardId==null) return null;
            const list=e.boardKind==='token'?tokensData:projectsData;
            return list.find(q=>String(q.id)===String(e.boardId))||null; }
        function chainTierInfo(e){ return e.chainTier==='focus'?{t:'★重点盯',c:'demo-good'}:e.chainTier==='fold'?{t:'折叠不进主库',c:'demo-bad'}:{t:'链上观察·待补',c:'demo-wait'}; }
        function chainZoneTxt(e){ if(!e.onBoard) return '未进主库';
            return '已在板 · '+(e.boardZone==='risk'?'高风险':e.boardZone==='old'?'老项目':e.boardZone==='meme'?'MEME库':'早期'); }
        function chainEvidence(e,b){ const ev=[]; const pids=e.program_ids||(e.program_id?[e.program_id]:[]);
            const reasons=(e.chainReasons||[]).filter(Boolean);
            if(e.aiNote&&reasons.length) ev.push([e.chainTier==='fold'?'折叠原因':'还差什么',reasons.map(escH).join(' · ')]);
            if(e.chainTier==='focus') ev.push(['重点依据','过硬闸 · 讨论真人够5 · 5要中'+(e.wantCount!=null?e.wantCount:'待核')]);
            const labels=(e.chainLabels||[]).filter(l=>!/^(讨论|玩法|开发者|官网成色|官网判定|仓库\d+天|活跃待核|资金)/.test(String(l)));
            if(labels.length) ev.push(['其它标签',labels.map(escH).join(' · ')]);
            if(e.twitterRegNote||e.domainRegNote) ev.push(['注册核查',escH([e.twitterRegNote,e.domainRegNote].filter(Boolean).join('；'))]);
            if(e.website) ev.push(['官网核查','<a href="'+safeHref(e.website)+'" target="_blank" rel="noopener" onclick="event.stopPropagation()">'+escH(e.website)+' ↗</a>'+(e.websiteVerified?' · 已验真':' · 待核')+(e.websiteSource?' · 来源 '+escH(e.websiteSource):'')]);
            ev.push(['程序与仓库',pids.length+' 个程序 · '+(e.repoAgeDays!=null&&e.repoAgeDays!==''?'仓库 '+escH(String(Math.round(Number(e.repoAgeDays))))+' 天'+(Number(e.repoAgeDays)>180?'（>180天）':''):'仓库待核')]);
            if(e.repo_url) ev.push(['代码仓库','<a href="'+safeHref(e.repo_url)+'" target="_blank" rel="noopener" onclick="event.stopPropagation()">'+escH(String(e.repo_url).replace(/^https?:\/\/github\.com\//,''))+' ↗</a>']);
            if(pids.length) ev.push(['程序地址',pids.map(pid=>'<code>'+escH(pid)+'</code> <a href="'+safeHref('https://solscan.io/account/' + pid)+'" target="_blank" rel="noopener" onclick="event.stopPropagation()">Solscan ↗</a>').join('<br>')]);
            ev.push(['升级权限',escH(e.authority_kind||'未知')+(e.upgrade_authority?' · <code>'+escH(e.upgrade_authority)+'</code>':'')]);
            ev.push(['最近调用',e.latest_call_at?escH(demoDT(e.latest_call_at))+' · 活跃待核（调用次数不算真实资金）':'活跃待核 · 最近调用待核（调用次数不算真实资金）']);
            const same=[]; if(e.sameAuthorityProjectN!=null&&Number(e.sameAuthorityProjectN)>=2) same.push('同升级权限 '+e.sameAuthorityProjectN+' 个项目');
            if(e.sameOwnerProjectN!=null&&Number(e.sameOwnerProjectN)>=2) same.push('同仓库主 '+e.sameOwnerProjectN+' 个项目');
            if(same.length) ev.push(['同源项目',same.map(escH).join(' · ')]);
            ev.push(['信号强度',escH(e.shadow_grade||'待核')+(e.siteClass?' · 官网判定'+escH(e.siteClass):'')]);
            if(b&&(b.review||{}).reviewed&&(b.review||{}).result) ev.push(['复评查过',escH(b.review.result)]);
            return ev; }
        function chainRowClick(row,kind,id){ if(id){ if(kind==='token') openTokenDetail(id); else openProjectDetail(id); return; }
            const btn=row.querySelector('.demo-ev-btn'); if(btn) btn.click(); }
        function chainRowHtml(e){ const b=chainBoardItem(e); const pids=e.program_ids||(e.program_id?[e.program_id]:[]);
            const web=e.website||(b&&(b.website||b.web))||'';
            const handle=demoHandle(b||e)||String(e.twitter||'').match(/(?:twitter|x)\.com\/@?([A-Za-z0-9_]{1,20})/i)?.[1]||'';
            const name=e.name||(b&&symName(b))||'名称待补';
            const nameHtml=web?'<a href="'+safeHref(web)+'" target="_blank" rel="noopener" onclick="event.stopPropagation()" title="'+escH(web)+'">'+escH(name)+' <span class="demo-faint">↗</span></a>':'<span title="'+escH(name)+'">'+escH(name)+'</span>';
            const links=[web?'':'<span class="demo-wait">官网待核</span>',(()=>{const _v=((x.cred||{}).verify)||{};const _ver=(x.officialMonitor||{}).identityStatus==='已验真'||(x.cred||{}).x_verified||_v.identity_verified;const _cand=_v.candidate_x||(x.cred||{}).candidate_x||'';if(!isT&&!_ver)return '<span class="demo-wait">'+officialPendingLabel(x)+(_cand?' · 候选号 @'+escH(_cand):'')+'</span>';return handle?'<a href="https://x.com/'+escH(handle)+'" target="_blank" rel="noopener" onclick="event.stopPropagation()">@'+escH(handle)+'</a>':'<span class="demo-wait">'+officialPendingLabel(x)+'</span>';})()].filter(Boolean).join(' · ');
            const st=chainTierInfo(e);
            const cat=(b?(e.boardKind==='token'?catNorm(b.category):projTypeTxt(b)):'')||(e.siteClass||'分类待核');
            const intro=(b&&(b.reviewSitePurpose||b.summary))||([web?siteHostOf(web):'',e.repo_url?String(e.repo_url).replace(/^https?:\/\/github\.com\//,'').split('/tree/')[0]:''].filter(Boolean).join(' · ')||'Solana 新部署程序');
            const concl=e.aiNote||String(e.chainConclusion||'').replace(/^[^：:]+[：:]/,'')||'结论待核';
            const score=e.reviewScore!=null?e.reviewScore:(b?b.reviewScore:null);
            const rev=b?reviewShort(b):{lab:e.onBoard?'暂无':'未进主库',title:e.onBoard?'已在板 · '+(e.boardZone||'')+'，复评暂无':'还没进主库，暂无 AI 首评/复评'};
            const revCls=/通过|坐实/.test(rev.lab)?'demo-good':/推翻/.test(rev.lab)?'demo-bad':/存疑|确认不碰/.test(rev.lab)?'demo-wait':'demo-faint';
            const ax=axOf(b&&b.ax?b:e); const axVals=ax.filter(v=>v!=null); const axLow=axVals.length?Math.min.apply(null,axVals):null;
            const axHtml=ax.map((v,i)=>{ if(v==null) return '<span class="demo-num demo-faint" title="'+(['产品','团队','币价'][i]+'待核')+'">—</span>';
                const low=axLow!=null&&v===axLow&&v<50;
                return '<span class="demo-num '+(low?'demo-low':v>=60?'demo-good':'demo-bad')+'" title="'+(['产品','团队','币价'][i]+v+(low?' · 短板轴':''))+'">'+v+'</span>'; }).join('');
            const devT=e.developerLabel||((e.cred||{}).dev_class)||'待核';
            const devCls=/具名|实名|公开/.test(devT)&&!/匿名/.test(devT)?'demo-good':'demo-wait';
            const repoOwner=String(e.repo_url||'').match(/github\.com\/([^/]+)\//i)?.[1]||'';
            const discN=e.discussAuthors!=null?e.discussAuthors:null;
            const discPre=discN==null?String((e.chainLabels||[]).find(l=>/^已查\d+人/.test(String(l)))||'').match(/\d+/)?.[0]:null;
            const disc=discN!=null?{t:discN+' 人',c:discN>=5?'demo-good':discN===0?'demo-bad':'demo-orange'}:discPre!=null?{t:'已查'+discPre+' 人',c:'demo-wait'}:{t:'待查',c:'demo-faint'};
            const play=String(e.noveltyLabel||'玩法待核').replace(/^玩法/,'')||'待核';
            const tokenTxt=e.tokenStatus==='已上线主网币·无合约CA'?'主网币 · 无CA':e.tokenStatus==='已发币'?'已发':e.tokenStatus==='未发币'?'未发':'发币待核';
            const bom=(b&&b.officialMonitor)||{}; const bcr=(b&&b.cred)||{}; const bcx=bcr.x||{}; const ecr=e.cred||{};
            let twReg=demoDateOnly(e.twitterRegistered||bom.registered||'');
            if(!twReg&&bcr.x_verified) twReg=demoDateOnly(bcx.joined||'');
            if(!twReg&&ecr.x_verified) twReg=demoDateOnly((ecr.x||{}).joined||'');
            const twDays=twReg?Math.floor((Date.now()-Date.parse(twReg+'T00:00:00+08:00'))/86400000):null;
            const twOk=twDays!=null&&twDays>=0; const twOld=twOk&&twDays>30;
            let domReg=demoDateOnly(e.domainRegistered||'');
            if(!domReg&&b&&b.createdBasis&&/域名/.test(b.createdBasis)) domReg=demoDateOnly(b.createdAt||'');
            const domDaysRaw=e.domainAgeDays!=null&&e.domainAgeDays!==''?e.domainAgeDays:(b&&b.domainAgeDays!=null&&b.domainAgeDays!==''?b.domainAgeDays:null);
            const domDays=domDaysRaw!=null&&isFinite(Number(domDaysRaw))?String(Math.round(Number(domDaysRaw))):null;
            const twStatus=['官方号待核','账号待验真','查不到','待查','母项目号','已验真','日期待核','作者号'].includes(e.twitterRegStatus)?e.twitterRegStatus:'待核';
            const domStatus=['共享托管','无官网','官网待核','查不到','待查','日期待核','母域名'].includes(e.domainRegStatus)?e.domainRegStatus:'待核';
            const twTitle=twOk?('推特注册 '+twReg+'（'+twDays+'天）'+(twOld?' · 注册>30天（无CA判老；有CA只看池龄）':'')+(e.twitterRegStatus==='母项目号'?' · 母项目官方号注册日，非子项目官方号':'')):(e.twitterRegNote||'推特注册待核');
            const domTitle=domReg?('域名注册 '+domReg+(e.domainRegNote?' · '+e.domainRegNote:'')):domDays!=null?('域名 '+domDays+' 天（注册日期待核）'+(e.domainRegNote?' · '+e.domainRegNote:'')):(e.domainRegNote||'域名注册待核');
            const latest=e.latest_call_at?{l1:demoDT(e.latest_call_at)+' 调用',l2:e.authority_kind||'升级权限待核'}:{l1:demoDT(e.latest_seen_at||e.seen_at||'')+' 发现',l2:e.authority_kind||'活跃待核'};
            const ev=chainEvidence(e,b); const evKey='chain:'+(e.key||pids[0]||name); const evOpen=!!demoEvidenceOpen[evKey];
            const row='<tr data-er-anchor="chain:'+escH(e.key||pids[0]||name)+'" class="demo-row'+(e.chainTier==='fold'?' demo-plain':'')+'" onclick="chainRowClick(this,'+jsArg(e.boardKind||'')+','+jsArg(e.boardId||'')+')">'
            +'<td class="demo-cell" data-l="项目"><div class="demo-name">'+nameHtml+'</div><div class="demo-links">'+links+'</div></td>'
            +'<td class="demo-cell" data-l="状态 · 分类"><span class="demo-status '+st.c+'" title="'+escH(st.t)+'">'+escH(st.t)+'</span><span class="demo-cat" title="'+escH(cat)+'">'+escH(cat)+'</span>'+'<span class="demo-l3" title="'+escH(chainZoneTxt(e))+'">'+escH(e.onBoard?(e.boardZone==='risk'?'高风险区':e.boardZone==='old'?'老项目区':e.boardZone==='meme'?'MEME库':'早期区'):'未进主库')+'</span></td>'
            +'<td class="demo-cell demo-c-intro" data-l="简介 · 简评"><div class="demo-intro" title="'+escH(intro)+'">'+escH(intro)+'</div><div class="demo-concl" title="'+escH(concl)+'">'+escH(concl)+'</div></td>'
            +'<td class="demo-cell demo-ai" data-l="AI 首评 · 复评">'+(score!=null?'<span class="demo-num '+(score>=60?'demo-good':'demo-bad')+'">'+score+'</span>':'<span class="demo-l1 demo-faint">待评</span>')+'<span class="demo-l2 '+revCls+'" title="'+escH(rev.title||'')+'">'+escH(rev.lab==='✓通过'?'✓ 通过':rev.lab)+'</span></td>'
            +'<td class="demo-cell demo-scores" data-l="产品 / 团队 / 币价">'+axHtml+'</td>'
            +'<td class="demo-cell" data-l="开发者"><span class="demo-l1" title="'+escH(devT)+'"><span class="demo-dot '+devCls+'"></span>'+escH(devT)+'</span>'+(repoOwner?'<span class="demo-l2" title="仓库主 '+escH(repoOwner)+'">'+escH(repoOwner)+'</span>':'')+'</td>'
            +'<td class="demo-cell demo-nums" data-l="推特注册 / 域名注册 / 发币"><span class="demo-l1 '+(twOk?(twOld?'demo-bad':''):'demo-wait')+'" title="'+escH(twTitle)+'">'+(twOk?twReg:twStatus)+'</span><span class="demo-l2 '+(domReg||domDays!=null?'':'demo-wait')+'" title="'+escH(domTitle)+'">'+(domReg||(domDays!=null?'域名 '+domDays+' 天':domStatus))+'</span><span class="demo-l3">'+escH(tokenTxt)+'</span></td>'
            +'<td class="demo-cell demo-nums" data-l="讨论真人 / 玩法 / 庄 · 资金"><span class="demo-l1 demo-disc '+disc.c+'">'+disc.t+'</span><span class="demo-l2 '+(play==='全新'?'demo-good':play==='复制'?'demo-bad':'')+'">'+escH(play)+'</span><span class="demo-l3" title="'+escH(demoWhaleTxt(e))+'">'+escH(demoWhaleTxt(e).replace('（无CA）',''))+'</span></td>'
            +'<td class="demo-cell demo-latest demo-c-latest" data-l="最新链上更新"><span class="demo-l1">'+escH(latest.l1)+'</span><span class="demo-l2" title="'+escH(latest.l2)+'">'+escH(latest.l2)+'</span></td>'
            +'<td class="demo-cell demo-src" data-l="来源脚本 · 发现"><span class="demo-l1"><code title="onchain-deploy">链上部署</code></span><span class="demo-l2">'+escH(demoDT(e.seen_at||e.latest_seen_at||'')||'待核')+'</span></td>'
            +'<td class="demo-cell demo-ops" data-l="操作" onclick="event.stopPropagation()"><span class="demo-btn-row">'
            +(e.boardId?'<button class="demo-op" onclick="chainRowClick(this.closest(\'.demo-row\'),'+jsArg(e.boardKind||'')+','+jsArg(e.boardId)+')">查看详情</button>':'')
            +(pids[0]?'<a class="demo-op" style="display:inline-flex;align-items:center;text-decoration:none" href="'+safeHref('https://solscan.io/account/' + pids[0])+'" target="_blank" rel="noopener">Solscan ↗</a>':'')
            +'</span>'+(ev.length?'<button class="demo-ev-btn" aria-expanded="'+(evOpen?'true':'false')+'" onclick="toggleDemoEvidence(this,'+jsArg(evKey)+')">证据 '+(evOpen?'▴':'▾')+'</button>':'')+'</td></tr>';
            const evRow=ev.length?'<tr class="demo-ev-row" style="display:'+(evOpen?'':'none')+'"><td colspan="11"><div class="demo-ev-body">'
                +ev.map(x=>'<div class="demo-ev"><span class="demo-k">'+escH(x[0])+'</span><span>'+x[1]+'</span></div>').join('')
                +'</div></td></tr>':'';
            return row+evRow; }

        function alllibLibOf(kind, x) {
            const z = kind === 'token' ? tokenZone(x) : projectZone(x);
            if (z === 'risk') { const _d = decideOf(x); return (_d && _d.riskCat === 'observe') ? '观察等待' : '高风险'; }
            if (z === 'old') return '老项目';
            if (decideState(x) === '精选') return '精选';
            if (z === 'pending') return '待核';
            if (z === 'meme') return 'MEME库';
            return libraryOf(kind, x) === 'early_ca' ? '早期CA' : '早期项目';
        }
        function alllibRows() {
            if (_erLite().length) {
                const rows = [];
                _erLite().forEach(a => { const o = _erLiteObj(a);
                    if (o.kind !== 'token' && o.kind !== 'project') return;
                    if (!_erLiteBase(o)) return;
                    const z = _erLiteEffZone(o);
                    const lib = z === 'risk' ? (String(o.riskMain || '').startsWith('未达早期项目标准') ? '观察等待' : '高风险') : z === 'old' ? '老项目'
                        : (o.state === '精选' && !manualRiskMap[o.kind + ':' + o.id] && !manualOldMap[o.kind + ':' + o.id]) ? '精选'
                        : z === 'meme' ? 'MEME库'
                        : ((o.lib === 'early_ca' || o.kind === 'token' || (o.kind === 'project' && o.ca && !o.lib)) ? '早期CA' : '早期项目');
                    rows.push({ kind: o.kind, x: o, time: o.time, name: o.displayName || o.name || '—', fullName: o.name || '', displayName: o.displayName || '', symbol: o.symbol || '', chain: (o.chain && o.chain !== '—') ? o.chain : '', src: o.src || '—', lib: lib, tag: alllibTagData(o.kind, o) });
                });
                rows.sort((a, b) => String(b.time).localeCompare(String(a.time)));
                return rows;
            }
            const rows = [];
            baseTokens().forEach(t => rows.push({ kind: 'token', x: t, time: t.discoveredTime || '', name: t.name || '—', fullName: t.name || '', symbol: t.symbol || '', chain: t.chain || '', src: t.src || '—', lib: alllibLibOf('token', t), tag: alllibTagData('token', t) }));
            baseProjects().forEach(p => rows.push({ kind: 'project', x: p, time: p.firstSeen || '', name: p.displayName || p.name || '—', fullName: p.name || '', displayName: p.displayName || '', symbol: p.symbol || '', chain: (p.chain && p.chain !== '—') ? p.chain : '', src: p.sources || '—', lib: alllibLibOf('project', p), tag: alllibTagData('project', p) }));
            rows.sort((a, b) => String(b.time).localeCompare(String(a.time)));
            return rows;
        }
        function alllibRevLab(score, code) {
            if (!code) return '';
            if (code.charAt(0) === 's') return code.slice(1);
            if (code === '存疑') return score == null ? '存疑' : (score >= 60 ? '推翻' : '确认不碰');
            return code;
        }
        function alllibTagData(kind, x) {
            if (x && ('discussAuthors' in x)) return { discuss: x.discussAuthors, whale: (x.whaleTier || '').startsWith('?') ? '' : (x.whaleTier || ''), whaleWhy: (x.whaleTier || '').startsWith('?') ? whaleWhyTxt(x.whaleTier.slice(1)) : '', funder: x.funder || '', ai: x.reviewScore, rev: alllibRevLab(x.reviewScore, x.revCode || ''), hasCa: !!(x.caFull || x.ca), computeSkip: x.computeSkip || '', discussSkip: x.discussSkip || '', riskMain: x.riskMain || '' };
            const d = (x && x.caDiscuss) || null;
            const r = (x && x.review) || null;
            let code = '';
            if (r && r.score != null) code = 's' + r.score;
            else if (r && r.reviewed) { const res = String(r.result || ''); code = res.startsWith('存疑') ? '存疑' : res.startsWith('坐实') ? '坐实误判' : res.includes('通过') ? '✓通过' : '已复评'; }
            else if (r && r.entered) code = '待复评';
            const _dec = decideOf(x);
            return { discuss: (d && d.status === 'ok' && _dec) ? _dec.discuss.stable : null,
                whale: ((x && x.whale) || {}).dtier || ((x && x.whale) || {}).tier || '', whaleWhy: whaleWhyTxt(x && x.whaleWhy), funder: (x && x.funder) || '',
                ai: x ? x.reviewScore : null, rev: alllibRevLab(x ? x.reviewScore : null, code),
                hasCa: !!(x && (x.caFull || x.ca)), computeSkip: _dec ? (_dec.labels.computeSkip || '') : '', discussSkip: _dec ? (_dec.labels.discussSkip || '') : '', riskMain: _dec ? (_dec.labels.riskMain || '') : '判定待核' };
        }
        function alllibSkipShort(s) {
            s = String(s || '');
            let m = /(?:dev|开发者)发币(\d+)/.exec(s); if (m) return '开发者发币' + m[1];
            m = /金主(?:集团\s*|关联)(\d+)/.exec(s); if (m) return '金主关联' + m[1] + '·集团';
            m = /AI(?:评分\d+)?<50/.exec(s); if (m) return 'AI<50';
            return s.split('·')[0].replace(/\s+/g, '');
        }
        function alllibTagsHtml(r) {
            if (r.lib === '老项目') return `<div class="flex flex-wrap gap-1 items-center"><span class="px-1.5 py-0.5 rounded border text-[10px] leading-tight whitespace-nowrap bg-dark-800 text-gray-400 border-gray-600" title="老项目只保留简单资料，不查AI/讨论/软指标/行情">老项目·只简单资料</span></div>`;
            const t = r.tag || alllibTagData(r.kind, r.x);
            const b = (cls, txt, tip) => `<span class="px-1.5 py-0.5 rounded border text-[10px] leading-tight whitespace-nowrap ${cls}"${tip ? ` title="${escH(tip)}"` : ''}>${escH(txt)}</span>`;
            const parts = [];
            parts.push(axBadge(r.x));  // 三轴并列（2026-12-19），全量库也不能只有一个分数
            const stopRecheck = (t.discuss != null && t.discussSkip) ? '·停复查' : '';
            if (t.discuss == null && t.discussSkip) parts.push(b('bg-dark-800 text-gray-500 border-gray-700', '推特讨论跳过（' + alllibSkipShort(t.discussSkip) + '）', '明确垃圾省算力不查：' + t.discussSkip)); else if (t.discuss == null) parts.push(b('bg-dark-800 text-gray-500 border-dashed border-gray-700', '推特讨论待查', '推特真人讨论排队中/未查，不等于无人讨论'));
            else if (t.discuss >= CA_DISCUSS_GREEN_AUTHORS) parts.push(b('bg-emerald-500/25 text-emerald-200 border-emerald-400/70 font-bold', '推特讨论真' + t.discuss + '人' + stopRecheck, '推特真人讨论人数够5' + (stopRecheck ? '；已有讨论数据，后续停复查：' + t.discussSkip : '')));
            else if (t.discuss === 0) parts.push(b('bg-rose-500/10 text-rose-300 border-rose-500/40 font-bold', '推特讨论真0人' + stopRecheck, '查过：推特无人真人讨论' + (stopRecheck ? '；停复查：' + t.discussSkip : '')));
            else parts.push(b('bg-orange-500/10 text-orange-300 border-orange-400/50 font-bold', '讨论不足5人·真' + t.discuss + '人' + stopRecheck, '真人讨论不足5人，三库不推不精选' + (stopRecheck ? '；停复查：' + t.discussSkip : '')));
            const wCls = { '大庄': 'bg-emerald-500 text-white border-emerald-300 font-extrabold whale-tier', '中庄': 'bg-emerald-200 text-emerald-950 border-emerald-100 font-extrabold whale-tier', '小庄': 'bg-gray-100 text-gray-900 border-white font-extrabold whale-tier', '弱痕迹': 'bg-teal-700 text-white border-dashed border-teal-300 font-bold whale-tier', '灰色': 'bg-gray-600 text-white border-dashed border-gray-400 font-bold whale-tier', '无庄': 'bg-gray-800 text-gray-200 border-gray-500 font-bold whale-tier' };
            if (t.whale) parts.push(b(wCls[t.whale] || wCls['无庄'], t.whale === '无庄' ? '无匹配' : t.whale, '族谱庄家档' + (t.whale === '无庄' ? '：查过了，赚钱钱包没对上族谱已知庄家钱包，可能是未收录庄家/散户/机器人，不能理解成肯定没庄家' : '')));
            else if (t.whaleWhy === '已上线主网币·无合约CA') parts.push(b('bg-dark-800 text-gray-400 border-dashed border-gray-600', t.whaleWhy, '自有主网币已上线，但没有合约地址；不认市面同名合约'));
            else if (!t.hasCa) parts.push(b('bg-dark-800 text-gray-500 border-gray-700', '未发币（无CA）', '还没有合约地址，发币后自动查'));
            else parts.push(b('bg-dark-800 text-gray-400 border-dashed border-gray-600', (t.whaleWhy || '查询中'), t.whaleWhy === '无匹配' ? '已匹配已有族谱记录，没对上；高风险/老项目只匹配不真查，不能理解成肯定没庄家' : '正在查，查完自动换标签，现在不能当没庄家看'));
            const gm = /集团\((\d+)\)/.exec(t.funder || '');
            if (gm) parts.push(b(parseInt(gm[1]) >= 3 ? 'bg-rose-500/10 text-rose-300 border-rose-500/40 font-bold' : 'bg-dark-700 text-gray-300 border-gray-600', '金主关联' + gm[1] + '·集团', '金主关联数（背后出钱钱包挂的币/dev数），≥3集团进高风险；与发币集团（dev发币≥3）分开'));
            else if (t.funder === '独立') parts.push(b('bg-emerald-500/10 text-emerald-300 border-emerald-500/40', '独立', '金主独立，未见集团'));
            else if (t.funder && t.funder !== '—' && t.funder !== '未知') parts.push(b('bg-dark-700 text-gray-300 border-gray-600', '金主' + t.funder, '发币金主'));
            else if (t.whaleWhy === '已上线主网币·无合约CA') parts.push(b('bg-dark-800 text-gray-500 border-dashed border-gray-700', '主网币·集团/资金待核', '已上线主网币无合约CA，金主/族谱/市场数据待核，不冒充已查清'));
            else if (!t.hasCa) parts.push(b('bg-dark-800 text-gray-500 border-gray-700', '未发币·不查集团', '还没发币，没有发币集团可查，不算待核'));
            else parts.push(b('bg-dark-800 text-gray-500 border-dashed border-gray-700', '集团待核（金主未查到）', '发币集团未查清，不编造'));
            const _seenH = (function () { const v = r.time; if (!v) return null; const d = new Date(String(v).replace(' ', 'T') + '+08:00'); return isNaN(d) ? null : (Date.now() - d.getTime()) / 36e5; })();
            const _stale24 = t.ai == null && !t.computeSkip && _seenH != null && _seenH > 24 && (r.lib === '高风险' || r.lib === '老项目');
            const aiTxt = (t.ai != null ? 'AI 首评' + t.ai + (t.computeSkip ? '·停复评（' + alllibSkipShort(t.computeSkip) + '）' : '') : (t.computeSkip ? 'AI跳过（' + alllibSkipShort(t.computeSkip) + '）' : _stale24 ? '超24h不评分' : 'AI 待评')) + (t.rev && t.rev !== '待复评' && !(t.ai == null && t.computeSkip) ? '·复评' + t.rev : (t.rev === '待复评' && !t.computeSkip ? '·复评待复评' : ''));
            const aiCls = t.ai == null ? 'bg-dark-800 text-gray-500 border-dashed border-gray-700'
                : t.ai >= 60 ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/40 font-bold'
                : 'bg-rose-500/10 text-rose-300 border-rose-500/30';
            parts.push(b(aiCls, aiTxt, t.computeSkip && t.ai == null ? '明确垃圾省算力不评：' + t.computeSkip : 'AI 首评/复评，≥60 绿 <60 红'));
            const riskMain = String(t.riskMain || '').replace(/\s+/g, '').replace('·已拉黑', '');
            if (r.lib === '观察等待' && riskMain)
                parts.push(b('bg-amber-500/10 text-rose-300 border-rose-500/40 font-bold', '观察等待：' + riskMain, '未达早期项目标准，早期项目只留真新玩法/新发射台'));
            else if (r.lib === '高风险' && riskMain && riskMain !== alllibSkipShort(t.computeSkip) && !(gm && (riskMain === '金主集团' + gm[1] || riskMain === '金主关联' + gm[1] + '·集团')))
                parts.push(b('bg-rose-500/10 text-rose-300 border-rose-500/40 font-bold', '高风险：' + riskMain, '进高风险主因'));
            return `<div class="flex flex-wrap gap-1 items-center">${parts.join('')}</div>`;
        }
        function alllibLibBadge(lib) {
            const cls = { '精选': 'bg-emerald-500/10 text-emerald-300 border-emerald-500/40', '早期项目': 'bg-emerald-500/10 text-emerald-300 border-emerald-500/40', '早期CA': 'bg-emerald-500/10 text-emerald-300 border-emerald-500/40', 'MEME库': 'bg-dark-700 text-gray-200 border-gray-500', '高风险': 'bg-dark-700 text-gray-400 border-gray-700', '观察等待': 'bg-amber-500/10 text-rose-300 border-rose-500/40', '老项目': 'bg-dark-700 text-gray-400 border-gray-700' }; // 分区标签颜色（2026-12-15 Ava）：只有精选/早期项目/早期CA绿框，高风险/老项目默认无色不红框
            return `<span class="px-1.5 py-0.5 rounded text-[10px] border ${cls[lib] || cls['老项目']}">${lib}</span>`;
        }
        function alllibLinkHtml(r) {
            const x = r.x, parts = [], seen = new Set();
            const norm = u => String(u || '').trim().replace(/\/$/, '').toLowerCase();
            const add = (url, lab) => { const k = norm(url); if (!url || seen.has(k)) return; seen.add(k);
                parts.push(`<a href="${safeHref(url)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" class="text-gray-300 hover:text-white underline underline-offset-2 whitespace-nowrap">${lab} ↗</a>`); };
            const g = gmgnLink(x);
            if (g) add(g, 'GMGN');
            else if (x.caFull || x.ca) parts.push('<span class="text-gray-500 whitespace-nowrap">GMGN：公链未知</span>');
            add(x.website || x.web || '', '官网');
            add(x.xLink || x.x || x.twitter || '', '推特');
            if (x.sourceUrl) add(x.sourceUrl, escH(x.sourceLabel || (/x\.com|twitter\.com/.test(x.sourceUrl) ? '推文' : '原文')));
            return parts.length ? parts.join(' <span class="text-gray-600">·</span> ') : '<span class="text-gray-600">—</span>';
        }


        function _pctTxt(v){ return v==null?'—':((v>=0?'+':'')+(v*100).toFixed(1)+'%'); }
        function _rateTxt(v){ return v==null?'—':(v*100).toFixed(1)+'%'; }
        function renderTrack(){
            const d=(window.publicData||{}).track;
            if(!d) return '<div class="er-empty er-empty-lg">战绩数据还没生成，下一轮构建后自动出现。</div>';
            const statRow=(label,s)=>`<tr class="border-b border-gray-800"><td class="py-2 px-3 text-sm text-gray-200">${label}</td><td class="py-2 px-3 text-sm font-mono text-gray-300">${s.n}</td><td class="py-2 px-3 text-sm font-mono text-gray-300">${s.n_mcap}</td><td class="py-2 px-3 text-sm font-mono ${s.median!=null&&s.median>=0?'text-emerald-300':'text-rose-300'}">${s.median!=null?_pctTxt(s.median):'覆盖不足不展示'}</td><td class="py-2 px-3 text-sm font-mono text-gray-300">${_rateTxt(s.ge2x)}</td><td class="py-2 px-3 text-sm font-mono text-gray-300">${_rateTxt(s.le90)}</td><td class="py-2 px-3 text-sm font-mono text-gray-300">${_rateTxt(s.alive)}</td></tr>`;
            const pushCard=(title,p)=>`<div class="bg-dark-800 border border-gray-800 rounded-lg p-4">
                <div class="text-sm font-bold text-white">${title}</div>
                <div class="grid grid-cols-2 gap-2 mt-3 text-xs text-gray-400">
                    <span>实推 <b class="text-white font-mono">${p.n}</b> 条</span><span>还在板上 <b class="text-white font-mono">${p.alive}</b></span>
                    <span>有市值数据 <b class="text-white font-mono">${p.n_mcap}</b></span><span>中位涨跌 <b class="font-mono ${p.median!=null&&p.median>=0?'text-emerald-300':'text-rose-300'}">${_pctTxt(p.median)}</b></span>
                    <span>到2倍 <b class="text-emerald-300 font-mono">${p.ge2x}</b> 个</span><span>跌&gt;90% <b class="text-rose-300 font-mono">${p.le90}</b> 个</span>
                </div>
                <div class="mt-3 space-y-1">${(p.recent||[]).slice(0,10).map(r=>`<div class="flex items-center gap-2 text-xs"><span class="text-gray-500 font-mono shrink-0">${escH(r.at)}</span><span class="text-gray-200 truncate">${escH(r.name||'')}</span>${whaleBadge(r)}${r.score!=null?`<span class="text-gray-500">AI ${r.score}</span>`:''}<span class="ml-auto font-mono ${r.pct!=null&&r.pct>=0?'text-emerald-300':'text-rose-300'}">${r.pct!=null?_pctTxt(r.pct):(r.on_board?'在板':'已下板')}</span></div>`).join('')||'<div class="text-xs text-gray-500">暂无实推记录</div>'}</div>
            </div>`;
            const maxDist=Math.max(1,...d.dist.map(x=>x.n));
            return `<div><h2 class="text-xl font-bold text-white">战绩对账</h2>
                <div class="text-xs text-gray-500 mt-1 leading-relaxed">口径：${escH(d.since)} 起入板时记账。${escH(d.window||'固定观察窗7天，下板按-100%计')}。涨上去又跌回来按现价算，在板缺市值单独计数不编造。样本还小（记账 ${d.total} 条），数字只作参考，别当胜率承诺。</div></div>
                <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">${pushCard('精选推送',d.premium)}${pushCard('早期入场推送',d.early_push)}</div>
                <div class="bg-dark-800 border border-gray-800 rounded-lg overflow-x-auto mt-4">
                    <div class="px-3 py-2 text-sm font-bold text-white border-b border-gray-800">放行 vs 被拦（入板时分区）</div>
                    <table class="w-full text-left min-w-[640px]"><thead><tr class="text-xs text-gray-500 border-b border-gray-800"><th class="py-2 px-3">组</th><th class="py-2 px-3">条数</th><th class="py-2 px-3">有涨跌数据</th><th class="py-2 px-3">中位涨跌</th><th class="py-2 px-3">到2倍率</th><th class="py-2 px-3">归零率</th><th class="py-2 px-3">存活率(在板)</th></tr></thead>
                    <tbody>${statRow('放行（早期区）',d.early)}${statRow('被拦·高风险',d.risk)}${statRow('被拦·老项目',d.old)}</tbody></table>
                </div>
                <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
                    <div class="bg-dark-800 border border-gray-800 rounded-lg p-4">
                        <div class="text-sm font-bold text-white">早期放行涨幅分布</div>
                        <div class="mt-3 space-y-2">${d.dist.map(x=>`<div class="flex items-center gap-2 text-xs"><span class="w-32 text-gray-400 shrink-0">${escH(x.label)}</span><div class="flex-1 h-3 bg-dark-700 rounded"><div class="h-3 rounded ${x.label.includes('涨')?'bg-emerald-500/70':'bg-rose-500/70'}" style="width:${Math.round(x.n/maxDist*100)}%"></div></div><span class="font-mono text-gray-300 w-8 text-right">${x.n}</span></div>`).join('')}</div>
                        <div class="text-[11px] text-gray-600 mt-2">含下板按-100%计的早期条目</div>
                    </div>
                    <div class="bg-dark-800 border border-gray-800 rounded-lg p-4">
                        <div class="text-sm font-bold text-white">按周（周一为始）</div>
                        <div class="mt-3 space-y-1.5">${d.weekly.map(w=>`<div class="flex items-center gap-2 text-xs flex-wrap"><span class="font-mono text-gray-400">${escH(w.week)} 周</span><span class="text-gray-300">入板 ${w.total} · 放行 ${w.passed}</span><span class="ml-auto font-mono ${w.median!=null&&w.median>=0?'text-emerald-300':'text-rose-300'}">中位 ${_pctTxt(w.median)}</span></div>`).join('')||'<div class="text-xs text-gray-500">暂无</div>'}</div>
                        <div class="text-sm font-bold text-white mt-4">误杀（被拦但涨≥2倍）</div>
                        <div class="mt-1.5 space-y-1">${d.missed.map(r=>`<div class="text-xs text-gray-300 flex items-center gap-1.5 flex-wrap">${escH(r.name)} ${whaleBadge(r)} <span class="text-emerald-300 font-mono">${_pctTxt(r.pct)}</span> <span class="text-gray-500">${escH(r.why)}</span></div>`).join('')||'<div class="text-xs text-gray-500">暂无</div>'}</div>
                        <div class="text-sm font-bold text-white mt-3">漏网（放行但跌&gt;90%）</div>
                        <div class="mt-1.5 space-y-1">${d.dead.map(r=>`<div class="text-xs text-gray-300 flex items-center gap-1.5 flex-wrap">${escH(r.name)} ${whaleBadge(r)} <span class="text-rose-300 font-mono">${_pctTxt(r.pct)}</span></div>`).join('')||'<div class="text-xs text-gray-500">暂无</div>'}</div>
                    </div>
                </div>
                <div class="text-[11px] text-gray-600 mt-4">本页为历史对账展示，非投资建议；过去表现不代表未来。</div>`;
        }
        function renderStatus(){
            const d=(window.publicData||{}).status;
            if(!d) return '<div class="er-empty er-empty-lg">状态数据还没生成，下一轮构建后自动出现。</div>';
            const _hc={ok:['bg-emerald-400','text-emerald-300'],warn:['bg-amber-400','text-amber-300'],fail:['bg-rose-500','text-rose-300 font-semibold'],unknown:['bg-gray-500','text-gray-500']};
            const lineRow=l=>{const c=_hc[l.health]||_hc.unknown;return `<div class="flex items-center gap-2 px-3 py-2.5 border-b border-gray-800 text-sm flex-wrap"><span class="w-2 h-2 rounded-full ${c[0]} shrink-0"></span><span class="text-gray-200">${escH(l.name)}</span><span class="text-xs ${c[1]}">${escH(l.health_txt||'无数据')}</span><span class="text-[11px] text-gray-600">${escH(l.cadence||'')}</span><span class="ml-auto text-xs font-mono ${l.health==='fail'?'text-rose-300':l.health==='warn'?'text-amber-300':'text-gray-500'}">最近一轮 ${escH(l.round_at||'时间待核')}</span></div>`;};
            const _bad=d.lines.filter(l=>l.health==='fail').length, _warn=d.lines.filter(l=>l.health==='warn').length;
            const _sum=_bad?`<span class="text-rose-300 font-semibold">${_bad} 条线疑似停摆</span>`:_warn?`<span class="text-amber-300">${_warn} 条线更新偏慢</span>`:'<span class="text-emerald-300">各线更新正常</span>';
            return `<div><h2 class="text-xl font-bold text-white">状态 / 更新日志</h2>
                <div class="text-xs text-gray-500 mt-1">数据生成 ${escH(d.generated_at||'时间待核')}（北京时间）· ${_sum} · 页面45秒自动探测新版</div>
                <div class="text-[11px] text-gray-600 mt-1">健康按每条线自己的节奏算最近一轮距今：超时未更新显红，不再只看「运行中」。</div></div>
                <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
                    <div class="bg-dark-800 border border-gray-800 rounded-lg overflow-hidden">
                        <div class="px-3 py-2 text-sm font-bold text-white border-b border-gray-800">采集线健康</div>
                        ${d.lines.map(lineRow).join('')}
                        <div class="px-3 py-2.5 text-xs text-gray-400">待判官网 ${d.ops.judge_pending!=null?d.ops.judge_pending:'—'} · 待评分 ${d.ops.score_pending!=null?d.ops.score_pending:'—'} · AI网关 ${d.ops.gateway_ok?'<span class="text-emerald-300">可达</span>':'<span class="text-rose-300 font-semibold">不可达</span>'}</div>
                    </div>
                    <div class="bg-dark-800 border border-gray-800 rounded-lg overflow-hidden">
                        <div class="px-3 py-2 text-sm font-bold text-white border-b border-gray-800">最近更新（规则与功能）</div>
                        ${d.changelog.map(c=>`<div class="flex gap-2 px-3 py-2 border-b border-gray-800 text-sm"><span class="font-mono text-xs text-gray-500 shrink-0 pt-0.5">${escH(c.date)}</span><span class="text-gray-300 text-xs leading-snug">${escH(c.title)}</span></div>`).join('')||'<div class="er-empty m-3">暂无更新记录</div>'}
                    </div>
                </div>
                <div class="text-[11px] text-gray-600 mt-4">本看板为信息筛选工具，非投资建议。币圈风险极高，决策自负。</div>`;
        }
        function renderContent() {
            const container = document.getElementById('tabContent');
            let _gwHolder = document.getElementById('gmgnWsHolder');
            if (!_gwHolder) { _gwHolder = document.createElement('div'); _gwHolder.id = 'gmgnWsHolder'; _gwHolder.style.display = 'none'; container.parentNode.insertBefore(_gwHolder, container.nextSibling); }
            if (currentTab !== 'gmgnws') _gwHolder.style.display = 'none';


            if (currentTab === 'projects') {
                const _earlyAll = visibleProjects().filter(p => libraryOf('project', p) === 'early_project');
                const list = earlyTimeOrder(_earlyAll.filter(p => officialVerified(p))); // 2026-12-27 Ava:官方号待核全不显示无豁免
                const _pendingHidden = baseProjects().filter(p => libraryOf('project', p) === 'early_project' && !officialVerified(p)).length; // 无验真不显示全库2026-12-27:隐藏数按全集算
                const tierOf = p => { const d = decideOf(p); return (d && d.earlyTier) || (projectZone(p) === 'early' ? '重点盯' : '其余'); };
                const tiers = [['重点盯', '原早期达门 · 等发币'], ['信号强', '高风险标签但讨论/官网/玩法有强信号 · 脚本巡官方号'], ['其余', '未发币全集其余条目 · 默认折叠']];
                const tierLists = tiers.map(([t]) => list.filter(p => tierOf(p) === t));
                const rowsHtml = arr => demoTableOpen('project') + (arr.length === 0 ? emptyRow(11, '本层暂时为空。') : arr.map(it => demoRowHtml('project', it, {}) + (expandedProjectId === it.id ? projectInlineDetailRow(it) : '')).join('')) + '</tbody></table></div>';
                container.innerHTML = `
                    <div class="flex items-center justify-between flex-wrap gap-x-3 gap-y-2">
                        <div>
                            <h2 class="text-xl font-bold text-white flex items-center flex-wrap gap-x-2 gap-y-1">
                                <span>早期项目库</span>
                                <span class="text-xs bg-dark-700 text-gray-300 px-2 py-0.5 rounded-full border border-gray-700">${list.length} 个未发币项目（重点盯 ${tierLists[0].length} · 信号强 ${tierLists[1].length} · 其余 ${tierLists[2].length}；官方号待核 ${_pendingHidden} 条不显示·后台巡检中验真自动回来·搜索可查；推特注册&gt;30天/域名&gt;90天在老项目库）</span>
                            </h2>
                        </div>
                        <div class="flex items-center gap-1.5 ml-auto shrink-0">
                            <select onchange="filters.nft=this.value;renderContent()" class="bg-dark-700 border border-gray-700 rounded-lg px-2 py-1 text-xs text-gray-200" title="NFT独立标记筛选·不等于发币">
                                <option value="all" ${filters.nft==='all'?'selected':''}>NFT全部</option>
                                <option value="issued" ${filters.nft==='issued'?'selected':''}>NFT已发</option>
                                <option value="unissued" ${filters.nft==='unissued'?'selected':''}>NFT未发</option>
                                <option value="pending" ${filters.nft==='pending'?'selected':''}>NFT待核</option>
                            </select>
                            ${chainSelectHtml(projectsData)}
                        </div>
                    </div>
                    <h3 class="text-sm font-bold text-emerald-300 mt-4 mb-1">★ 重点盯 ${tierLists[0].length} 条 <span class="text-[11px] text-gray-500 font-normal">${tiers[0][1]}</span></h3>
                    ${rowsHtml(tierLists[0])}
                    <h3 class="text-sm font-bold text-gray-200 mt-5 mb-1">信号强 ${tierLists[1].length} 条 <span class="text-[11px] text-gray-500 font-normal">${tiers[1][1]}</span></h3>
                    ${rowsHtml(tierLists[1])}
                    <details class="mt-5"><summary class="text-sm font-bold text-gray-300 cursor-pointer">其余未发币 ${tierLists[2].length} 条 <span class="text-[11px] text-gray-500 font-normal">${tiers[2][1]}</span></summary>
                    ${rowsHtml(tierLists[2])}
                    </details>
                    ${officialObserveHtml()}
                `;
            } else if (currentTab === 'tokens' || currentTab === 'meme') {
                const _isMemeTab = currentTab === 'meme'; const list = earlyTimeOrder(visibleTokens().filter(t => ['early','meme'].includes(tokenZone(t)))); const memeProjList = earlyTimeOrder(visibleProjects().filter(p => projectZone(p) === 'meme'));
                const issuedProjList = _isMemeTab ? [] : earlyTimeOrder(visibleProjects().filter(p => projectZone(p) === 'early' && libraryOf('project', p) === 'early_ca'));
                const displayListT = list.map((item, index) => ({ type: 'row', item, index }));
                container.innerHTML = `
                    <div class="flex items-center justify-between flex-wrap gap-x-3 gap-y-2">
                        <div>
                            <h2 class="text-xl font-bold text-white flex items-center flex-wrap gap-x-2 gap-y-1">
                                <span>${'早期 CA 库'}</span>
                                <span class="text-xs bg-dark-700 text-gray-300 px-2 py-0.5 rounded-full border border-gray-700">${(list.length + issuedProjList.length + memeProjList.length) + ' 条（代币 ' + list.length + ' · 已发币项目 ' + issuedProjList.length + ' · MEME项目 ' + memeProjList.length + '）'}</span>
                            </h2>
                        </div>
                        <div class="flex items-center gap-1.5 ml-auto shrink-0">
                        ${chainSelectHtml(tokensData)}
                        </div>
                    </div>
                    ${demoTableOpen('ca')}${list.length === 0 && !issuedProjList.length ? emptyRow(11, _isMemeTab ? 'MEME 库暂时为空：迷因分类过其他闸后会自动进来；命中其他高风险标签的在高风险区。' : '早期库暂时为空：新项目过闸后会自动进来，可以先看高风险区被拦的原因。') : displayListT.map((it) => demoRowHtml('token', it.item, {}) + (expandedTokenId === it.item.id ? tokenInlineDetailRow(it.item) : '')).join('')}</tbody></table></div>
                    ${memeProjList.length ? '<h3 class="text-sm font-bold text-gray-300 mt-5 mb-1">迷因项目（未发币/项目条目） ' + memeProjList.length + ' 条</h3>' + riskCatTable('project', memeProjList.map((x, idx) => ({x, idx}))) : ''}
                    ${!_isMemeTab && issuedProjList.length ? '<h3 class="text-sm font-bold text-gray-300 mt-5 mb-1">已发币真新项目（单条迁入早期CA库） ' + issuedProjList.length + ' 条</h3>' + riskCatTable('project', issuedProjList.map((x, idx) => ({x, idx}))) : ''}
                `;
            } else if (currentTab === 'raw') {
                const uni0 = visibleUniverse();
                const laneOf = e => { const x = e.kind === 'token' ? tokensData.find(t => t.id === e.id) : projectsData.find(q => q.id === e.id); const _d = decideOf(x); return _d ? _d.premium.lane : '待核'; };
                const uni = uni0.slice().sort((a, b) => (laneOf(a) === '可买代币' ? 0 : 1) - (laneOf(b) === '可买代币' ? 0 : 1));
                const buyN = uni.filter(e => laneOf(e) === '可买代币').length;
                const mergedCnt = uni.filter(e => e.mergedFrom).length;

                container.innerHTML = `
                    <div class="flex items-center justify-between flex-wrap gap-x-3 gap-y-2">
                        <div>
                            <h2 class="text-xl font-bold text-white flex items-center flex-wrap gap-x-2 gap-y-1">
                                <span>精选 · 情报总账</span>
                                <span class="text-xs bg-dark-700 text-gray-400 px-2 py-0.5 rounded-full border border-gray-700">可买代币 ${buyN} · 平台币 ${uni.filter(e => e.premiumClass === '平台币').length} · 基建 ${uni.filter(e => e.premiumClass === '基建').length} · 迷因币 ${uni.filter(e => e.premiumClass === 'meme').length}</span>
                            </h2>
                        </div>
                        <div class="flex items-center space-x-3">
                            <div class="flex bg-dark-800 border border-gray-700 rounded-lg p-0.5 text-xs">
                                ${[['all','全部'],['project','项目'],['token','CA']].map(([v, l]) => `
                                    <button onclick="filters.uniType=${jsArg(v)};renderContent()" class="px-3 py-1 rounded transition-colors ${filters.uniType === v ? 'bg-indigo-600 text-white font-medium' : 'text-gray-400 hover:text-white'}">${l}</button>`).join('')}
                            </div>
                            <div class="flex bg-dark-800 border border-gray-700 rounded-lg p-0.5 text-xs">
                                ${[['all','全类别'],['平台币','平台币'],['基建','基建'],['meme','迷因币']].map(([v, l]) => `
                                    <button onclick="filters.premiumClass=${jsArg(v)};renderContent()" class="px-3 py-1 rounded transition-colors ${filters.premiumClass === v ? 'bg-indigo-600 text-white font-medium' : 'text-gray-400 hover:text-white'}">${l}</button>`).join('')}
                            </div>
                            ${chainSelectHtml([...tokensData, ...projectsData])}
                            <select onchange="filters.sort=this.value;renderContent()" class="bg-dark-800 border border-gray-700 rounded-lg px-2 py-1.5 text-gray-300 text-xs focus:outline-none">
                                <option value="serious" ${filters.sort === 'serious' ? 'selected' : ''}>认真分</option>
                                <option value="score" ${filters.sort === 'score' ? 'selected' : ''}>AI 评分</option>
                                <option value="time" ${filters.sort === 'time' ? 'selected' : ''}>发现时间</option>
                            </select>
                        </div>
                    </div>

                    ${demoTableOpen('ca')}${uni.length === 0 ? emptyRow(11, '今天没有合格的精选。宁缺毋滥：过不了硬闸和评分门槛的不会硬凑，先看早期库。') : (premiumShowAll ? uni : uni.slice(0, 15)).map((e, index, arr) => { const laneHead = (index === 0 || laneOf(arr[index - 1]) !== laneOf(e)) ? '<tr class="bg-dark-900/70"><td colspan="11" class="py-2 px-3 text-sm font-bold ' + (laneOf(e) === '可买代币' ? 'text-emerald-300' : 'text-gray-200') + '">' + (laneOf(e) === '可买代币' ? '🟢 可买代币' : laneOf(e) === '已发主网币' ? '⛏ 已发主网币（无合约CA）' : '⏳ 等发币项目（等什么写在名称下）') + ' · ' + uni.filter(u => laneOf(u) === laneOf(e)).length + ' 条</td></tr>' : ''; const x = e.kind === 'token' ? tokensData.find(t => t.id === e.id) : projectsData.find(q => q.id === e.id); if (!x) return laneHead; const expanded = e.kind === 'token' ? expandedTokenId === e.id : expandedProjectId === e.id; return laneHead + demoRowHtml(e.kind, x, {caCols: e.kind === 'token'}) + (expanded ? (e.kind === 'token' ? tokenInlineDetailRow(x) : projectInlineDetailRow(x)) : ''); }).join('')}${uni.length > 15 ? '<tr><td colspan="11" class="py-2 px-3"><button onclick="premiumShowAll=!premiumShowAll;renderContent()" class="er-expand w-full">' + (premiumShowAll ? '收起 ▴' : '展开其余 ' + (uni.length - 15) + ' 条 ▾') + '</button></td></tr>' : ''}</tbody></table></div>
                `;

                const waitlist = projectsData.filter(p => { const d = decideOf(p); return officialVerified(p) && !!(d && d.premium.waitlist) && !p.manualRisk; });
                if (waitlist.length) {
                    container.innerHTML += `<div class="bg-dark-800 border border-gray-800 rounded-lg p-4 mt-3"><h3 class="text-sm font-bold text-gray-200">⏳ 等发币观察 · 基建未发币（${waitlist.length} 条，不算精选，CA 出现后自动转精选判定）</h3><div class="mt-2 space-y-1.5">${waitlist.map(p => `<div class="flex items-center gap-2 text-xs flex-wrap"><span class="font-bold text-white">${escH(p.displayName || p.name)}</span>${premiumClassBadge(p)}<span class="text-gray-400">AI ${p.reviewScore != null ? p.reviewScore : '—'}</span>${axBadge(p)}<span class="text-gray-500">${escH(decideOf(p) ? decideOf(p).premium.wait : '')}</span>${whaleBadge(p)}${p.website ? `<a href="${safeHref(p.website)}" target="_blank" rel="noopener" class="text-gray-300 hover:text-white underline">${escH(p.website.replace(/^https?:\/\//, '').split('/')[0])}</a>` : ''}${caDiscussLine(p)}</div>`).join('')}</div></div>`;
                }
            } else if (currentTab === 'old') {
                const otAll = sortByFetchTime(oldTokens());
                const opAll = sortByFetchTime(oldProjects());
                const ot = otAll.filter(t => roTokenMatch('old', t));
                const op = opAll.filter(p => roProjMatch('old', p));
                container.innerHTML = `
                    <div class="flex items-center justify-between flex-wrap gap-x-3 gap-y-2">
                        <div>
                            <h2 class="text-xl font-bold text-white flex items-center flex-wrap gap-x-2 gap-y-1">
                                <span>老项目</span>
                                <span class="text-xs bg-gray-500/20 text-gray-300 border-gray-500/30 px-2 py-0.5 rounded-full border">${_erLite().length ? _erLiteCounts().old : oldTokens().length + oldProjects().length} 条</span>
                            </h2>
                        </div>
                        ${roFilterBar('old', otAll, opAll)}
                    </div>
                    <h3 class="text-sm font-bold text-gray-300 mt-2 mb-2">代币 · CA（${ot.length}）</h3>
                    ${demoTableOpen('ca')}${ot.length === 0 ? emptyRow(11) : ot.slice(0, effLimit('old','oldT',ot.length)).map((t, i) => caRowHtml(t, i, {old: true})).join('') + moreBar('oldT', ot.length, effLimit('old','oldT',ot.length), 11)}</tbody></table></div>
                    <h3 class="text-sm font-bold text-gray-300 mt-5 mb-2">项目 · 未发币（${op.length}）</h3>
                    ${demoTableOpen('project')}${op.length === 0 ? emptyRow(11) : op.slice(0, effLimit('old','oldP',op.length)).map((p, i) => projRowHtml(p, i, {old: true})).join('') + moreBar('oldP', op.length, effLimit('old','oldP',op.length), 11)}</tbody></table></div>
                `;
            } else if (currentTab === 'risk') {
                const rtAll = sortByFetchTime(riskTokens()); // 纯抓取时间倒序最新在上(2026-12-14 Ava)
                const rpAll = sortByFetchTime(riskProjects());
                const pendAll = [...pendingTokens().map(x => ({x, kind: 'token'})), ...pendingProjects().map(x => ({x, kind: 'project'}))]; // decide 缺失待核区：可见、不进早期/精选/推送
                const rt = rtAll.filter(t => roTokenMatch('risk', t));
                const rp = rpAll.filter(p => roProjMatch('risk', p));
                const gr = grokRiskProjects().slice().sort((a, b) => String(b.last_seen || b.first_seen || '').localeCompare(String(a.last_seen || a.first_seen || '')));
                grokRiskListCache = gr;
                const escG = escH; // 2026-12-13 XSS修复：统一 escH（原只转 & <，title 引号可击穿）
                container.innerHTML = `
                    <div class="flex items-center justify-between flex-wrap gap-x-3 gap-y-2">
                        <div>
                            <h2 class="text-xl font-bold text-white flex items-center flex-wrap gap-x-2 gap-y-1">
                                <span>高风险</span>
                                <span class="text-xs bg-rose-500/10 text-rose-300 border-rose-500/30 px-2 py-0.5 rounded-full border">${_erLite().length ? _erLiteCounts().risk : riskTokens().length + riskProjects().length + gr.length} 条</span>${pendAll.length ? `<span class="text-xs bg-gray-500/15 text-gray-300 border-gray-500/40 px-2 py-0.5 rounded-full border">判定待核 ${pendAll.length} 条</span>` : ''}
                            </h2>
                        </div>
                        ${roFilterBar('risk', rtAll, rpAll)}
                    </div>
                    ${goodMemeCards(rt, rp)}
                    ${pendAll.length ? `<h3 class="text-sm font-bold text-gray-300 mt-5 mb-2">判定待核 <span class="text-xs bg-gray-500/15 text-gray-300 border border-gray-500/40 px-2 py-0.5 rounded-full">${pendAll.length} 条</span> <span class="text-[11px] text-gray-500 font-normal">后端 decide 缺失，前端不自算判定；补齐后自动分区</span></h3><div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">${pendAll.map(({x, kind}) => `<div class="bg-dark-800 border border-gray-800 rounded-lg p-4"><div class="font-bold text-white text-sm truncate">${escH(symName(x))}</div><span class="px-1.5 py-0.5 rounded bg-gray-500/15 text-gray-300 border border-gray-500/40 text-[10px]">判定待核</span>${whaleBadge(x)}<div class="mt-1">${axBadge(x)}</div>${conclusionLine(x)}</div>`).join('')}</div>` : ''}
                    ${riskCatSections(rt, rp)}
                    ${gr.length ? `
                    <h3 class="text-sm font-bold text-gray-300 mt-5 mb-2">Grok 雷达 · 手动移入（${gr.length}）</h3>
                    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                        ${gr.map((p, gi) => `
                        <div class="bg-dark-800 border border-gray-800 rounded-lg p-4 flex flex-col">
                            <div class="flex items-center gap-2 flex-wrap">
                                <span class="font-bold text-white text-sm" title="${escG(symName(p))}">${escG(symName(p))}</span>
                                ${p.chain ? `<span class="font-mono bg-dark-700 text-gray-300 px-1.5 py-0.5 rounded text-[10px]">${escG(p.chain)}</span>` : ''}
                                <span class="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/30 text-[10px]">手动移入</span>
                                ${p.judgment ? `<span class="px-1.5 py-0.5 rounded ${(String(p.judgment).indexOf('重点盯') >= 0 || String(p.judgment).indexOf('🔥') >= 0) ? 'bg-dark-700 text-gray-100 font-bold border border-gray-600' : 'bg-dark-700 text-gray-400 border-gray-700'} text-[10px]">判断 ${escG(p.judgment)}</span>` : ''}
                            </div>
                            <div class="mt-1">${axBadge(p)}</div>
                            ${p.mechanism ? `<div class="text-xs text-gray-400 mt-2 leading-relaxed">${escG(p.mechanism)}</div>` : ''}
                            <div class="border-t border-gray-800 mt-auto pt-2 flex items-end justify-between gap-2" style="margin-top:auto">
                                <div class="text-[11px] text-gray-500 pt-2">${(p.radars || []).map(escG).join(' · ')}${p.first_seen ? ' · ' + escG(p.first_seen) : ''}</div>
                                <button onclick="restoreGrokRiskAt(${gi})" class="shrink-0 text-[10px] bg-dark-700 hover:bg-dark-600 text-gray-300 hover:text-white px-2 py-1 rounded transition-colors">移回 Grok</button>
                            </div>
                        </div>`).join('')}
                    </div>` : ''}
                `;
            } else if (currentTab === 'mobai') {
                const all = (typeof mobaiData !== 'undefined' ? mobaiData : []).filter(x => x.xver === 1); // 无验真不显示全库2026-12-27
                const fmtT = iso => { try { return new Date(iso).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }); } catch (e) { return iso || ''; } };
                const rowHtml = x => {
                    let det = x.detail || '';
                    let ttl = x.title || '';
                    if (x.kind === 'website' && ttl.includes('本次新增')) {
                        const cut = ttl.indexOf('本次新增');
                        const rest = ttl.slice(cut).trim();
                        ttl = ttl.slice(0, cut).trim();
                        if (rest && !det.includes(rest.slice(0, 16))) det = (rest + ' ' + det).trim();
                    }
                    const rawDesc = String(x.desc || '');
                    const mergedM = rawDesc.match(/近7天共\s*(\d+)\s*条已合并/);
                    const merged = mergedM ? +mergedM[1] : 0;
                    let sum = '';
                    if (x.kind !== 'website') { sum = rawDesc; }
                    else {
                        let t = rawDesc.replace(/https?:\/\/\S+/g, '')
                            .replace(/官网变更[:：]\s*项目[:：][^信号]*信号[:：]/, '')
                            .replace(/近7天共\s*\d+\s*条已合并/g, '')
                            .replace(/当日\s*\d+\s*条/g, '')
                            .replace(/\s+/g, ' ').trim();
                        t = t.split(/官网变更[:：]/)[0].split(/\d{2}-\d{2}\s+\d{2}:\d{2}/)[0].trim().replace(/[·:：\s]+$/, '');
                        if (!t || t.length < 4) t = x.tag || '官网变更';
                        sum = t.length > 72 ? t.slice(0, 72) + '…' : t;
                    }
                    const d = x.discuss;
                    const dN = d ? (d.stable != null ? d.stable : d.preAuthors) : null;
                    const zoneTag = x.onBoard
                        ? `<span class="px-1.5 py-0.5 rounded border text-[10px] shrink-0 ${x.boardZone === 'risk' ? 'bg-dark-700 text-gray-400 border-gray-700' : x.boardZone === 'old' ? 'bg-gray-500/15 text-gray-300 border-gray-500/40' : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'}">已在板 · ${x.boardZone === 'risk' ? '高风险' : x.boardZone === 'old' ? '老项目' : x.boardZone === 'meme' ? 'MEME库' : '早期'}</span>`
                        : '<span class="px-1.5 py-0.5 rounded bg-gray-500/15 text-gray-400 border border-gray-600/40 text-[10px] shrink-0">未进主库</span>';
                    const aiLine = x.onBoard
                        ? `<div class="mob-1line text-xs mt-1"><span class="text-gray-500">AI</span> ${x.aiScore != null ? `<b class="${x.aiScore >= 60 ? 'text-emerald-300' : 'text-rose-300'}">${escH(x.aiScore)}</b>` : '<span class="text-gray-500">待评</span>'}${dN != null ? ` <span class="${dN >= 5 ? 'text-emerald-300 font-semibold' : 'text-orange-300'}">· 讨论真${dN}人</span>` : ''} <span class="text-gray-400">${escH(x.aiNote || x.boardSummary || '')}</span></div>`
                        : '';
                    const detailBits = [
                        x.onBoard ? axBadge(x) : '',
                        rawDesc && rawDesc !== sum ? escH(rawDesc) : '',
                        det ? escH(det) : '',
                        !x.onBoard && x.notBoardReason ? escH(x.notBoardReason) : '',
                        extDiscussLine(x),
                    ].filter(Boolean).join('\n');
                    return `
                            <div class="sig-row mob-card bg-dark-900 border border-gray-800 rounded-lg px-3 py-2.5 cursor-pointer flex flex-col" title="点击展开 / 收起详情" onclick="const d=this.querySelector('.sig-detail');if(d){d.classList.toggle('hidden');this.classList.toggle('mob-open');const b=this.querySelector('.mob-toggle');if(b)b.textContent=d.classList.contains('hidden')?'详情 ▾':'收起 ▴'}">
                                <div class="flex items-center gap-2 flex-nowrap min-w-0">
                                    <span class="font-bold text-white text-sm mob-1line min-w-0" title="${escH(ttl)}">${escH(ttl)}</span>
                                    ${x.kind === 'website' ? `<span class="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 text-[10px] shrink-0">${escH(x.tag || '网站异动')}</span>` : `<span class="px-1.5 py-0.5 rounded bg-dark-700 text-gray-400 border border-gray-700 text-[10px] shrink-0">热门推特</span>`}
                                    ${zoneTag}
                                    ${x.resonance ? '<span class="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 text-[10px] shrink-0">共振</span>' : ''}
                                    ${(x.whale && x.whale.tier) ? whaleBadge(x) : ''}
                                </div>
                                <div class="mob-1line text-xs text-gray-300 mt-1.5" title="${escH(rawDesc)}">${escH(sum)}</div>
                                ${aiLine}
                                ${detailBits ? `<div class="sig-detail hidden mt-2 pt-2 border-t border-gray-800 text-[11px] leading-relaxed text-gray-400 whitespace-pre-wrap break-words">${detailBits}</div>` : ''}
                                <div class="mt-auto pt-1.5 flex items-center gap-2 text-[11px]">
                                    <span class="font-mono text-gray-500 whitespace-nowrap">${fmtT(x.time)}</span>
                                    ${merged > 1 ? `<span class="text-gray-500 whitespace-nowrap">近7天 ${merged} 条已合并</span>` : ''}
                                    <span class="ml-auto flex items-center gap-2.5 whitespace-nowrap">
                                    ${x.web ? `<a href="${safeHref(x.web)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" class="text-gray-300 hover:text-white">官网</a>` : ''}
                                    ${x.xUrl ? `<a href="${safeHref(x.xUrl)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" class="text-gray-300 hover:text-white">推特</a>` : ''}
                                    ${x.onBoard && x.boardId ? `<button onclick="event.stopPropagation();${x.boardKind === 'token' ? 'openTokenDetail' : 'openProjectDetail'}(${jsArg(x.boardId)})" class="text-gray-200 hover:text-white underline underline-offset-2">查看详情 →</button>` : ''}
                                    ${detailBits ? '<span class="mob-toggle text-gray-500">详情 ▾</span>' : ''}
                                    </span>
                                </div>
                            </div>`;
                };
                const mobMore = (list, limit) => list.length <= limit
                    ? `<div class="mob-cols">${list.map(rowHtml).join('')}</div>`
                    : `<div class="mob-cols">${list.slice(0, limit).map(rowHtml).join('')}</div><button data-more="展开其余 ${list.length - limit} 条 ▾" data-less="收起 ▴" onclick="const m=this.nextElementSibling;m.classList.toggle('hidden');this.textContent=m.classList.contains('hidden')?this.dataset.more:this.dataset.less" class="er-expand w-full mt-1">展开其余 ${list.length - limit} 条 ▾</button><div class="hidden"><div class="mob-cols mt-1.5">${list.slice(limit).map(rowHtml).join('')}</div></div>`;
                const colCard = (title, icon, list, emptyText, limit) => `
                    <div class="bg-dark-800 border border-gray-800 rounded-lg overflow-hidden overflow-x-auto">
                        <div class="flex items-center justify-between px-4 py-3 border-b border-gray-800">
                            <span class="font-bold text-white text-sm"><i class="fa-solid ${icon} mr-2 text-gray-300"></i>${title}</span>
                            <span class="text-xs bg-dark-700 text-gray-300 px-2 py-0.5 rounded-full border border-gray-700">${list.length} 条</span>
                        </div>
                        <div class="p-2">
                            ${list.length ? mobMore(list, limit || 10) : `<div class="px-3 py-6 text-xs text-gray-500">${emptyText}</div>`}
                        </div>
                    </div>`;
                const np = all.filter(x => x.kind === 'new_project');
                const ws = all.filter(x => x.kind === 'website');
                const dayOf = iso => { try { const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(iso)); const g = k => (parts.find(x => x.type === k) || {}).value || ''; return g('year') + '-' + g('month') + '-' + g('day'); } catch (e) { return ''; } };
                const todayStr = dayOf(new Date().toISOString());
                const isTodayM = x => dayOf(x.time) === todayStr;
                const tAll = all.filter(isTodayM).slice().sort((a, b) => String(b.time || '').localeCompare(String(a.time || '')));
                const tNp = tAll.filter(x => x.kind === 'new_project').length;
                const tWs = tAll.filter(x => x.kind === 'website').length;
                const npH = np.filter(x => !isTodayM(x));
                const wsH = ws.filter(x => !isTodayM(x));
                container.innerHTML = `
                    <div class="bg-dark-800 border border-gray-800 rounded-lg px-5 py-3.5">
                        <h2 class="text-xl font-bold text-white">机器人信号 · 今日新发现 ${tAll.length} 条</h2>
                        <p class="text-xs text-gray-400 mt-1">热门推特 ${tNp} 条（只看热度）· 入场信号 ${tWs} 条（官网真变化）· 近 7 天共 ${all.length} 条 · 官网盯守 ${(mobaiSiteWatch && mobaiSiteWatch.watching) || 0} 个早期未发币项目${mobaiSiteWatch && mobaiSiteWatch.updated ? '（上轮 ' + escH(String(mobaiSiteWatch.updated).slice(5, 16).replace('T', ' ')) + '）' : ''} · 点卡片看详情</p>
                    </div>
                    <div class="flex items-baseline gap-3 mt-6">
                        <h3 class="text-sm font-bold text-white">今日新发现</h3>
                        <span class="text-xs text-gray-500">左热门推特 / 右入场信号</span>
                    </div>
                    ${tAll.length ? `<div class="grid grid-cols-1 xl:grid-cols-2 gap-4 mt-3"><div><div class="text-xs text-gray-500 mb-1.5">热门推特 · ${tNp} 条</div>${tNp ? mobMore(tAll.filter(x => x.kind !== 'website'), 9) : '<div class="er-empty">今日暂无</div>'}</div><div><div class="text-xs text-gray-500 mb-1.5">入场信号 · ${tWs} 条</div><div class="mob-cols">${tAll.filter(x => x.kind === 'website').map(rowHtml).join('') || '<div class="er-empty">今日暂无</div>'}</div></div></div>` : '<div class="er-empty mt-3">暂无新信号。</div>'}
                    <div class="flex items-baseline gap-3 mt-6">
                        <h3 class="text-sm font-bold text-white">历史数据</h3>
                        <span class="text-xs text-gray-500">近 7 天其余信号 · 左热门推特 / 右网站异动</span>
                    </div>
                    <div class="grid grid-cols-1 xl:grid-cols-2 gap-4 mt-3">
                        ${colCard('热门推特', 'fa-fire', npH, '暂时没有更早的热门推特信号。', 9)}
                        ${colCard('网站异动 · 入场信号', 'fa-globe', wsH, '暂时没有更早的入场信号。')}
                    </div>
                `;
            } else if (currentTab === 'grok') {
                const gd = (typeof grokData !== 'undefined' && grokData) ? grokData : {};
                const grokZoneOf = p => isGrokRisk(p) ? 'risk' : (p.boardZone || 'unmatched');
                const grokAll = (gd.projects || []).filter(p => p.xver === 1); // 无验真不显示全库2026-12-27
                const grokCounts = { early: 0, risk: 0, old: 0, unmatched: 0 };
                grokAll.forEach(p => { grokCounts[grokZoneOf(p)] = (grokCounts[grokZoneOf(p)] || 0) + 1; });
                if (!window._grokZoneFilter) window._grokZoneFilter = 'early';
                const gzf = window._grokZoneFilter;
                const gps = grokAll.filter(p => gzf === 'all' || grokZoneOf(p) === gzf)
                    .slice().sort((a, b) => String(b.last_seen || b.first_seen || '').localeCompare(String(a.last_seen || a.first_seen || '')))
                    .sort((a, b) => (a.ai_score == null) - (b.ai_score == null) || (b.ai_score || 0) - (a.ai_score || 0));
                const hbs = gd.heartbeats || [];
                const esc = escH; // 2026-12-13 XSS修复：统一 escH
                const radarNames = [...new Set(hbs.map(h => h.radar).filter(Boolean))];
                const radarCards = radarNames.map(rn => {
                    const mine = hbs.filter(h => h.radar === rn).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
                    const latest = mine[0] || {};
                    const hits = mine.filter(h => h.result === 'hit').length;
                    return `<div class="bg-dark-800 border border-gray-800 rounded-lg px-4 py-3">
                        <div class="flex items-center justify-between flex-wrap gap-x-3 gap-y-2">
                            <span class="font-bold text-white text-sm">${esc(rn)}</span>
                            ${latest.result === 'hit' ? '<span class="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 text-[10px]">最近有货</span>' : '<span class="px-1.5 py-0.5 rounded bg-dark-700 text-gray-400 border border-gray-700 text-[10px]">最近空报</span>'}
                        </div>
                        <div class="text-[11px] text-gray-500 mt-1">最近运行 ${esc(noYear(latest.date || '—'))} · 共 ${mine.length} 次 / 有货 ${hits} 次</div>
                    </div>`;
                }).join('');
                const _dp = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
                const _pv = k => (_dp.find(x => x.type === k) || {}).value || '';
                const today = _pv('year') + '-' + _pv('month') + '-' + _pv('day');
                const dateLabel = parseInt(_pv('month'), 10) + ' 月 ' + parseInt(_pv('day'), 10) + ' 日';
                const isToday = p => (p.sightings || []).some(x => x.date === today) || p.first_seen === today || p.last_seen === today;
                const todayList = grokAll.filter(isToday)
                    .slice().sort((a, b) => (a.ai_score == null) - (b.ai_score == null) || (b.ai_score || 0) - (a.ai_score || 0));
                const todayNew = todayList.filter(p => p.first_seen === today && !p.direction_signal).length;
                const keyCount = todayList.filter(p => (p.judgment || '').indexOf('重点盯') >= 0).length;
                const mailboxSet = [...new Set(hbs.map(h => h.mailbox).filter(Boolean))];
                const jBadge = j => {
                    if (!j) return '';
                    if (j.indexOf('重点盯') >= 0 || j.indexOf('🔥') >= 0) return `<span class="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 font-bold border border-emerald-500/30 text-[10px]">判断 ${esc(j)}</span>`;
                    if (/避|风险|放弃|不碰|垃圾/.test(j)) return `<span class="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/30 text-[10px]">判断 ${esc(j)}</span>`;
                    return `<span class="px-1.5 py-0.5 rounded bg-dark-700 text-gray-400 border border-gray-700 text-[10px]">判断 ${esc(j)}</span>`;
                };
                const linkHtml = l => {
                    const u = l.url || (l.raw && l.raw.charAt(0) === '@' ? 'https://x.com/' + l.raw.slice(1) : '');
                    if (u) return `<a href="${safeHref(u)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" class="text-gray-300 hover:text-white">${esc(l.type || '链接')}</a>`;
                    return `<span class="text-gray-400">${esc(l.type || '链接')}：${esc(l.raw || '')}</span>`;
                };
                const xLinks = p => {
                    const posts = [];
                    const seen = new Set();
                    let profile = '';
                    (p.links || []).forEach(l => {
                        if (l.url && /x\.com|twitter\.com/.test(l.url)) {
                            const mm = /^https:\/\/(x\.com|twitter\.com)\/([A-Za-z0-9_]+)\/?$/.exec(l.url);
                            if (mm) { if (!profile) profile = 'https://x.com/' + mm[2]; }
                            else if (!seen.has(l.url)) { seen.add(l.url); posts.push(`<a href="${safeHref(l.url)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" class="text-gray-300 hover:text-white">${esc(l.type || 'X原帖')}</a>`); }
                        }
                        const m2 = /@([A-Za-z0-9_]+)/.exec(l.raw || '');
                        if (m2 && !profile) profile = 'https://x.com/' + m2[1];
                    });
                    const h = (p.x_handle || '').replace(/^@/, '');
                    if (h) profile = 'https://x.com/' + h;
                    const out = posts.slice();
                    if (profile) out.push(`<a href="${safeHref(profile)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" class="text-gray-300 hover:text-white break-all">${escH(profile)}</a>`);
                    return out;
                };
                const gmgnUrl = p => {
                    const ca = (p.contract_addresses || [])[0];
                    if (!ca) return '';
                    const c = (p.chain || '').toLowerCase();
                    const slug = (c.indexOf('bsc') >= 0 || c.indexOf('bnb') >= 0) ? 'bsc'
                        : c.indexOf('robinhood') >= 0 ? 'robinhood'
                        : c.indexOf('base') >= 0 ? 'base'
                        : (c.indexOf('ethereum') >= 0 || c === 'eth') ? 'eth'
                        : c.indexOf('elysium') >= 0 ? 'elysium'
                        : c.indexOf('xlayer') >= 0 || c.indexOf('x layer') >= 0 ? 'xlayer'
                        : c.indexOf('arbitrum') >= 0 ? 'arbitrum'
                        : c.indexOf('avalanche') >= 0 ? 'avalanche'
                        : c.indexOf('polygon') >= 0 ? 'polygon'
                        : c.indexOf('hyperevm') >= 0 ? 'hyperevm'
                        : c.indexOf('tron') >= 0 ? 'tron'
                        : (c.indexOf('solana') >= 0 || c === 'sol') ? 'sol' : '';
                    return slug ? 'https://gmgn.ai/' + slug + '/token/' + ca : '';
                };
                const mbShort = m => String(m || '').replace(/@gmail\.com$/, '') + ' 箱';
                const grokDiscussLine = p => {
                    const d = p.discuss;
                    const base = 'pt-1.5 mt-1 border-t border-gray-800/70 text-[11px] leading-snug break-words ';
                    if (!d) return `<div class="${base}text-gray-500">推特讨论：待查（${esc(p.discussWhy || '排队中')}）</div>`;
                    if (d.status !== 'ok') {
                        if (d.skip) return `<div class="${base}text-gray-500">推特讨论：跳过（${esc(d.skip)}·明确垃圾省算力不查）</div>`;
                        return `<div class="${base}text-gray-500">推特讨论：待查（${esc(d.reason || '排队中，首评后自动查')}）</div>`;
                    }
                    if (d.legFailPending) return `<div class="${base}text-gray-500">推特讨论：待查（搜索腿失败，下轮重试）</div>`;
                    const at = d.checked_at ? String(d.checked_at).slice(5, 16).replace('T', ' ') : '';
                    if (d.stable == null) return d.preAuthors != null ? `<div class="${base}${d.preAuthors >= 5 ? 'text-emerald-300 font-semibold' : d.preAuthors === 0 ? 'text-rose-300 font-bold' : 'text-orange-300 font-bold'}">推特讨论：已查${d.preAuthors}人·满1小时复查${discussDevSeg(d)} · 查于 ${esc(at)}</div>` : `<div class="${base}text-gray-500">推特讨论：待查（排队中，首评后自动查） · 查于 ${esc(at)}</div>`;
                    const hot = d.stable >= 5;
                    const cls = hot ? 'text-emerald-300 font-semibold' : d.stable === 0 ? 'text-rose-300 font-bold' : 'text-orange-300 font-bold';
                    return `<div class="${base}${cls}" title="${escH(discussTip(d))}">推特讨论：${d.stable_posts != null ? d.stable_posts : (d.human_posts || 0)}帖/真${d.stable}人${discussDevSeg(d)} · 查于 ${esc(at)}</div>`;
                };
                const card = p => `
                    <div class="bg-dark-900 border border-gray-800 rounded-lg p-4 flex flex-col h-full hover:border-gray-600 transition-colors">
                        <div class="flex items-center gap-2 flex-wrap">
                            <span class="font-bold text-white text-sm" title="${esc(symName(p))}">${esc(symName(p))}</span>
                            ${p.chain ? `<span class="font-mono bg-dark-700 text-gray-300 px-1.5 py-0.5 rounded text-[10px]">${esc(p.chain)}</span>` : ''}
                            ${jBadge(p.judgment)}
                            ${(p.resonance || 1) >= 2 ? `<span class="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 text-[10px]">共振 · ${p.resonance} 个雷达</span>` : ''}
                            ${(() => { const z = grokZoneOf(p); const zm = { meme: ['MEME库', 'bg-dark-700 text-gray-200 border-gray-500'], early: ['早期', 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'], risk: ['高风险', 'bg-dark-700 text-gray-400 border-gray-700'], old: ['老项目', 'bg-dark-700 text-gray-400 border-gray-700'], unmatched: ['未在板', 'bg-dark-700 text-gray-500 border-gray-700'] }; const zz = (z === 'risk' && p.boardRiskCat === 'observe') ? ['观察等待', 'bg-amber-500/10 text-rose-300 border-rose-500/40'] : (zm[z] || zm.unmatched); return `<span class="px-1.5 py-0.5 rounded border text-[10px] ${zz[1]}">${zz[0]}</span>`; })()}
                            ${p.direction_signal ? '<span class="px-1.5 py-0.5 rounded bg-dark-700 text-gray-400 border-gray-700 text-[10px]">方向信号</span>' : ''}
                            ${p.is_fork ? '<span class="px-1.5 py-0.5 rounded bg-dark-700 text-gray-400 border border-gray-700 text-[10px]">fork</span>' : ''}
                            ${p.is_cluster ? '<span class="px-1.5 py-0.5 rounded bg-dark-700 text-gray-400 border border-gray-700 text-[10px]">集群行</span>' : ''}
                            ${whaleBadge(p)}
                        </div>
                        <div class="mt-1">${axBadge(p)}</div>
                        ${p.ai_score != null ? `<div class="mt-2 rounded-lg border ${scoreTint(p.ai_score, true)} px-2.5 py-2">
                            <div class="flex items-center gap-2 flex-wrap text-[11px]">
                                <span class="text-slate-300/90 font-semibold">AI 首评</span><span class="font-bold ${scoreCls300(p.ai_score)}">${p.ai_score} 分${p.ai_verdict ? ' · ' + esc(p.ai_verdict) : ''}</span>
                                ${(p.ai_auth != null) ? `<span class="text-gray-400">${subScore('真实', p.ai_auth, true)} · ${subScore('进展', p.ai_cap, true)} · ${subScore('新鲜', p.ai_fresh, true)}</span>` : ''}
                                ${p.ai_from_board ? '<span class="text-gray-500">（主库评分）</span>' : ''}
                            </div>
                            ${p.ai_note ? `<div class="text-xs text-gray-200 mt-1 leading-snug">${esc(p.ai_note)}</div>` : ''}
                            ${p.ai_review && p.ai_review.result ? `<div class="text-[11px] mt-1"><span class="${reviewToneCls(p.ai_review.result, p.ai_score)} font-semibold">AI 复评</span><span class="${p.ai_review.result.startsWith('存疑') && p.ai_score != null && p.ai_score >= 60 ? 'text-gray-100 font-bold' : 'text-gray-400'}">：${esc(p.ai_review.result)}</span>${p.ai_review.at ? ' <span class="text-gray-600">' + esc(p.ai_review.at) + '</span>' : ''}</div>` : '<div class="text-[11px] text-gray-600 mt-1">AI 复评：待复评</div>'}
                            ${grokDiscussLine(p)}
                        </div>` : `<div class="text-[11px] text-gray-600 mt-2">AI 首评：未评</div>${grokDiscussLine(p)}`}
                        ${p.mechanism ? `<div class="text-xs text-gray-300 mt-2 leading-relaxed">${esc(p.mechanism)}</div>` : ''}
                        ${p.status ? `<div class="text-xs text-gray-400 mt-1.5">状态：<span class="text-gray-200">${esc(p.status)}</span></div>` : ''}
                        <div class="text-[11px] text-gray-500 mt-1.5">${timeStatusHtml(p)}</div>
                        ${(p.contract_addresses || []).length ? `<div class="text-[11px] text-gray-500 mt-1.5 font-mono" title="${p.contract_addresses.map(esc).join(' / ')}">CA：${p.contract_addresses.map(a => a.length > 13 ? esc(a.slice(0, 6)) + '…' + esc(a.slice(-4)) : esc(a)).join(' / ')}</div>` : ''}
                        ${p.note ? `<div class="text-[11px] text-gray-400 mt-1.5 leading-snug">${esc(p.note)}</div>` : ''}
                        <div class="mt-auto">
                            ${(xLinks(p).length || gmgnUrl(p)) ? `<div class="border-t border-gray-800 mt-3 pt-2 flex items-center gap-2 flex-wrap text-[11px]">${xLinks(p).join('<span class="text-gray-700">|</span>')}${gmgnUrl(p) ? `<a href="${safeHref(gmgnUrl(p))}" target="_blank" rel="noopener" onclick="event.stopPropagation()" class="ml-auto px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 hover:text-white">GMGN ↗</a>` : ''}</div>` : ''}
                            <div class="border-t border-gray-800 mt-2 pt-2 flex items-end justify-between gap-2">
                                <div class="text-[11px] text-gray-500 leading-relaxed">
                                <span class="text-gray-400">${(p.radars || []).map(esc).join(' · ')}</span>
                                ${(p.source_mailboxes || []).length ? `<span class="text-gray-600"> · </span><span title="${(p.source_mailboxes || []).map(esc).join(', ')}">${(p.source_mailboxes || []).map(mbShort).map(esc).join(' / ')}</span>` : ''}
                                <span class="text-gray-600"> · </span>${esc(p.first_seen || '')}${p.last_seen && p.last_seen !== p.first_seen ? ' → ' + esc(p.last_seen) : ''}${(p.sightings_count || 0) > 1 ? ' · ' + p.sightings_count + ' 次出现' : ''}
                                </div>
                                <button data-gk="${encodeURIComponent(p.name || '')}" onclick="event.stopPropagation(); askMoveGrokToRisk(this)" class="shrink-0 text-[10px] bg-dark-700 hover:bg-dark-600 text-gray-300 hover:text-white border border-gray-700 px-2 py-1 rounded transition-colors">移到高风险</button>
                            </div>
                        </div>
                    </div>`;

                container.innerHTML = `
                    <div class="bg-dark-800 border border-gray-800 rounded-lg p-5">
                        <h2 class="text-xl font-bold text-white">Grok 雷达 · 全部 ${grokAll.length} 条（早期 ${grokCounts.early || 0}）· 今日新发现 ${dateLabel}</h2>
                        <p class="text-xs text-gray-400 mt-1.5">三邮箱 Grok 邮件合并：有货拆卡、空报记心跳。判断为 Grok 原文、未经核实。</p>
                        <div class="flex flex-wrap gap-x-4 gap-y-1.5 mt-3 text-xs text-gray-300">
                            <span>✓ 今日名单 <b class="text-white">${todayList.length}</b> 条（含再出现；今日新进 ${todayNew}，左栏今N数新进）</span>
                            <span>✓ 其中标「重点盯」<b class="text-white">${keyCount}</b> 个</span>
                            <span>✓ 在跑雷达 <b class="text-white">${radarNames.length}</b> 个 · 分布在 <b class="text-white">${mailboxSet.length}</b> 个邮箱</span>
                            <span>✓ 共振优先看</span>
                        </div>
                        <div class="flex flex-wrap gap-2 mt-3">
                            ${[['early', '早期'], ['meme', 'MEME库'], ['risk', '高风险'], ['unmatched', '未在板'], ['all', '全部']].map(([k, label]) => `<button onclick="window._grokZoneFilter='${k}'; renderContent();" class="text-xs px-2.5 py-1 rounded-full border ${gzf === k ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 font-bold' : 'bg-dark-700 text-gray-400 border-gray-700 hover:text-white'}">${label} ${k === 'all' ? grokAll.length : (grokCounts[k] || 0)}</button>`).join('')}
                            <span class="text-[11px] text-gray-500 self-center">与主库同口径，默认只看早期</span>
                        </div>
                    </div>
                    <div class="flex items-baseline gap-3 mt-6">
                        <h3 class="text-sm font-bold text-white">今日 Grok 新项目 ${todayList.length} 条</h3>
                        <span class="text-xs text-gray-500">${noYear(today)} 只显新项目带官网，老项目在全量/老项目库，顶部搜索可查</span>
                    </div>
                    ${todayList.length ? `<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 mt-3">${todayList.map(card).join('')}</div>` : '<div class="er-empty mt-3">今日暂无（约09:40采集）。</div>'}
                    <div class="flex items-baseline gap-3 mt-6">
                        <h3 class="text-sm font-bold text-white">雷达状态</h3>
                        <span class="text-xs text-gray-500">最近运行与有货</span>
                    </div>
                    <div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 mt-3">${radarCards}</div>
                    <div class="flex items-baseline gap-3 mt-6">
                        <h3 class="text-sm font-bold text-white">全部项目（当前筛选区）</h3>
                        <span class="text-xs text-gray-500">当前筛选区 · 按 AI 分排序</span>
                        <span class="ml-auto text-xs bg-dark-700 text-gray-300 px-2 py-0.5 rounded-full border border-gray-700">${gps.length} 个</span>
                    </div>
                    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 mt-3">${gps.map(card).join('')}</div>
                `;
            } else if (currentTab === 'search') {
                if (!_erSearchReady()) { container.innerHTML = _erLiteLoadingHtml('搜索'); _erEnsureSearchShard(); }
                else {
                const res = searchUniverse().filter(e => matchQuery(e)).sort((a, b) => searchRank(a) - searchRank(b) || String(b.time || '').localeCompare(String(a.time || ''))); // 排序等>开头>包含 P0-4
                container.innerHTML = `
                    <div class="flex items-center justify-between flex-wrap gap-x-3 gap-y-2">
                        <div>
                            <h2 class="text-xl font-bold text-white flex items-center flex-wrap gap-x-2 gap-y-1">
                                <span>搜索结果</span>
                                <span class="text-xs bg-dark-700 text-gray-300 px-2 py-0.5 rounded-full border border-gray-700">${res.length} 个</span>
                            </h2>
                        </div>
                    </div>
                    <div class="bg-dark-800 border border-gray-800 rounded-lg overflow-hidden overflow-x-auto shadow-lg">
                        <table class="w-full text-left border-collapse">
                            <thead><tr class="border-b border-gray-800 bg-dark-900/50 text-xs font-semibold text-gray-400 uppercase tracking-wider"><th class="py-3 px-3">#</th><th class="py-3 px-3">名称</th><th class="py-3 px-3">分区</th><th class="py-3 px-3">AI 评分</th><th class="py-3 px-3">来源 / 时间</th></tr></thead>
                            <tbody class="divide-y divide-gray-800 text-sm">
                                ${res.length === 0 ? emptyRow(5, '没找到「' + escH(filters.q) + '」。换个短一点的词试试，或检查拼写；名称/简称/域名/X账号输入 2 个字母以上就能搜。') : res.slice(0, pageState.search).map((e, i) => `
                                    <tr data-er-anchor="${e.kind}:${escH(e.id)}" class="hover:bg-dark-700/50 transition-colors cursor-pointer align-top" onclick="${e.pageTab ? `gotoSearchPage('${e.pageTab}')` : e.kind === 'token' ? `openTokenDetail(${jsArg(e.id)})` : `openProjectDetail(${jsArg(e.id)})`}">
                                        <td class="py-3 px-3 font-mono text-gray-500 text-xs">${pad(i + 1)}</td>
                                        <td class="py-3 px-3"><span class="font-bold text-white" title="${escH(symName(e))}">${escH(symName(e) || '—')}</span>${e.pageTab ? '' : starIcon(e.kind, e.id)} <span class="font-mono bg-dark-700 text-gray-300 px-1.5 py-0.5 rounded text-[10px]">${escH(e.chain || '')}</span>${e.discussAuthors != null ? `<span class="ml-1 px-1.5 py-0.5 rounded border text-[10px] font-bold ${e.discussAuthors >= 5 ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30' : 'bg-orange-500/10 text-orange-300 border-orange-400/50'}" title="推特真人讨论人数（判定取近3次合格检查最高）">讨论真${e.discussAuthors}人</span>` : `<span class="ml-1 px-1.5 py-0.5 rounded border border-dashed border-gray-600 text-[10px] text-gray-400" title="推特讨论待查/未进主库不查，不等于无人讨论">讨论待查</span>`} ${whaleBadge(e)}<div class="mt-1">${axBadge(e)}</div>${e.caFull ? `<div class="font-mono text-[10px] text-gray-500 mt-0.5 max-w-[240px] truncate">${escH(e.caFull.slice(0, 12))}…${e.web ? ' · ' + escH(siteHostOf(e.web)) : ''}</div>` : ''}${(e.sameCaPeers || []).length ? `<div class="mt-1 flex flex-wrap gap-1">${sameCaBadge(e)}</div>` : ''}${e.sameCaPushHold ? `<div class="mt-1 text-[10px] text-rose-300">${escH(e.sameCaPushHold)}</div>` : ''}</td>
                                        <td class="py-3 px-3"><span class="px-1.5 py-0.5 rounded text-[10px] bg-dark-700 text-gray-300 border border-gray-700">${sectionOf(e)}</span>${sectionReasonHtml(e)}</td>
                                        <td class="py-3 px-3">${e.pageTab && e.reviewScore == null ? '<span class="text-xs text-gray-500">—</span>' : aiDualInline(e)}</td>
                                        <td class="py-3 px-3 text-xs text-gray-400">${escH(e.src || '')} · ${escH(String(e.time || '').slice(0, 16))}</td>
                                    </tr>`).join('') + moreBar('search', res.length, pageState.search, 5)}
                            </tbody>
                        </table>
                    </div>
                `;
                }
            } else if (currentTab === 'chaindeploy') {
                const cd = (typeof chainDeployData !== 'undefined' && chainDeployData) ? chainDeployData : {};
                const lt = cd.latest || {};
                const evs = (cd.events || []).filter(e => e.xver === 1); // 无验真不显示全库2026-12-27
                let projs = (cd.projects || []).filter(x => x.xver === 1); // 无验真不显示全库2026-12-27
                if (!projs.length && evs.length) {
                    const byRepo = {};
                    evs.forEach(e => { const m = String(e.repo_url || '').match(/github\.com\/([^/]+\/[^/]+)/i); const k = m ? 'repo:' + m[1].toLowerCase() : 'prog:' + (e.program_id || ''); if (!byRepo[k]) byRepo[k] = Object.assign({}, e, { key: k, program_ids: [], chainTier: e.chainTier || 'observe', chainLabels: e.chainLabels || [], chainReasons: e.chainReasons || [], chainConclusion: e.chainConclusion || '' }); if (e.program_id && !byRepo[k].program_ids.includes(e.program_id)) byRepo[k].program_ids.push(e.program_id); });
                    projs = Object.values(byRepo);
                }
                projs.sort((a, b) => String(b.latest_seen_at || b.seen_at || '').localeCompare(String(a.latest_seen_at || a.seen_at || '')));
                const focus = projs.filter(x => x.chainTier === 'focus');
                const observe = projs.filter(x => x.chainTier !== 'focus' && x.chainTier !== 'fold');
                const fold = projs.filter(x => x.chainTier === 'fold');
                const section = (title, desc, list) => list.length ? `<div class="mt-4"><h3 class="text-sm font-bold text-white">${title} <span class="text-xs text-gray-500 font-normal">${list.length} 个项目 · ${desc} · 显示最新${Math.min(10,list.length)}条</span></h3><div class="mt-2">${demoTableOpen('chain')}${list.slice(0,10).map(chainRowHtml).join('')}</tbody></table></div>${list.length>10?`<button data-more="展开其余 ${list.length-10} 条 ▾" data-less="收起 ▴" onclick="const m=this.nextElementSibling;m.classList.toggle('hidden');this.textContent=m.classList.contains('hidden')?this.dataset.more:this.dataset.less" class="er-expand w-full mt-2">展开其余 ${list.length-10} 条 ▾</button><div class="hidden mt-2">${demoTableOpen('chain')}${list.slice(10).map(chainRowHtml).join('')}</tbody></table></div>`:''}</div>` : '';
                container.innerHTML = `
                    <div class="flex items-center justify-between flex-wrap gap-x-3 gap-y-2">
                        <div class="flex items-center flex-wrap gap-x-3 gap-y-1">
                            <h2 class="text-xl font-bold text-white">链上部署</h2>
                            <span class="text-xs bg-dark-700 text-gray-300 px-2 py-0.5 rounded-full border border-gray-700">${focus.length + observe.length} 个重点盯+观察 · 共 ${projs.length} 个非老项目 · 折叠 ${fold.length} 个${(cd.oldExcluded||[]).filter(x => x.xver === 1).length ? ' · 老项目已移全量 '+(cd.oldExcluded||[]).filter(x => x.xver === 1).length+' 个' : ''}</span>
                        </div>
                        <span class="text-xs text-gray-500">最近一轮 ${escH(shortDT(lt.at || '')) || '—'} · Solana 新部署程序，先有产品、可能还没发币</span>
                    </div>
                    <details class="er-cd-note text-xs text-gray-400 mt-2"><summary class="cursor-pointer text-gray-300">这一页是干嘛的：抢在发币前发现先部署程序的项目（点开看说明）</summary><div class="space-y-0.5 mt-1">
                        <div>这一页是干嘛的：很多项目先把程序部署上链、过段时间才发币。我们盯 Solana 上新出现的已验证程序，抢在发币前发现项目。同一仓库多个程序算一个项目。</div>
                        <div>✓ <b class="text-gray-200">★重点盯</b>：过全部硬闸 + 讨论真人≥5 + 5要至少中3；<b class="text-gray-200">链上观察·待补</b>：有验真官网但讨论/玩法/官网判定还没齐，自动复查，讨论涨到5人且过闸自动进早期；<b class="text-gray-200">折叠不进主库</b>：弱信号/无官网/官网抓错待核/仓库超180天/同权限或同仓主≥3个项目/匿名双无，只留本页可搜索；<b class="text-gray-200">老项目不在本页展示</b>：推特注册超30天或域名超90天移老项目/全量库简单资料，不查AI不查讨论。</div>
                        <div>✓ 与早期项目库同一张表：项目 / 状态·分类 / 简介·简评 / AI首评·复评 / 产品·团队·币价 / 开发者 / 推特注册·域名注册·发币 / 讨论真人·玩法·庄 / 最新链上更新 / 来源脚本·发现 / 操作；标头只写一次，行高固定，推特/域名无日期显状态词（官方号待核/账号待验真/查不到/共享托管/无官网/官网待核，原因看title与证据，母项目号日期在title标明身份）、推特注册超30天红字（无CA判老，有CA只看池龄）；证据只放行内没有的程序与仓库、程序地址、权限和原因。</div>
                        <div>✓ 官网先验真：赏金/审计/验证/explorer 等第三方链接不当官网；未发币只标资金待确认，不拿调用次数冒充真实资金。</div>
                    </div></details>
                    ${projs.length ? section('★重点盯', '过硬闸且讨论真人够5', focus) + section('链上观察·待补', '有官网、标签未齐，自动复查', observe) + (fold.length ? `<details class="mt-4"><summary class="text-sm font-bold text-gray-300 cursor-pointer">折叠不进主库 ${fold.length} 个项目（点开看，搜索也能查）</summary><div class="mt-2">${demoTableOpen('chain')}${fold.slice(0,10).map(chainRowHtml).join('')}</tbody></table></div></details>` : '')
                    : '<div class="er-empty mt-3">暂无新增。基线已建，名单有新程序验证通过时自动出现在这里。</div>'}
                `;
            } else if (currentTab === 'watchlist') {
                const items = watchlist.map(w => {
                    const [kind, id] = w.key.split(':');
                    if (kind === 'project') {
                        const p = projectsData.find(x => x.id === id);
                        return p ? { kind, id, time: w.addedAt, data: p } : null;
                    }
                    const t = tokensData.find(x => x.id === id);
                    return t ? { kind, id, time: w.addedAt, data: t } : null;
                }).filter(Boolean);
                container.innerHTML = `
                    <div class="flex items-center justify-between flex-wrap gap-x-3 gap-y-2">
                        <div>
                            <h2 class="text-xl font-bold text-white flex items-center flex-wrap gap-x-2 gap-y-1">
                                <span>我的收藏与长期追踪</span>
                                <span class="text-xs bg-dark-700 text-gray-300 px-2 py-0.5 rounded-full border border-gray-700">${items.length} 项追踪中</span>
                            </h2>
                        </div>
                    </div>

                    ${items.length === 0 ? `
                    <div class="er-empty er-empty-lg">
                        <p class="text-sm">暂无关注 · 在名称旁点 ☆ 加入</p>
                    </div>` : `
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        ${items.map(it => it.kind === 'project' ? `
                        <div onclick="openProjectDetail(${jsArg(it.id)})" class="bg-dark-800 border border-gray-700 rounded-lg p-5 hover:border-gray-600 transition-colors cursor-pointer">
                            <div class="flex justify-between items-start">
                                <div>
                                    <div class="font-bold text-white text-base" title="${escH(symName(it.data))}">${escH(symName(it.data))} <span class="text-xs font-mono bg-dark-700 px-2 py-0.5 rounded text-gray-300 ml-1">${escH(it.data.chain || '')}</span> ${whaleBadge(it.data)}</div>
                                    <div class="text-xs text-gray-400 mt-1">赛道: ${it.data.category} · 评分 ${it.data.score}</div>
                                </div>
                                <span class="text-xs bg-dark-700 text-gray-300 px-2.5 py-1 rounded-full font-mono">早期项目档案</span>
                            </div>
                            <p class="text-xs text-gray-300 mt-3 line-clamp-2">${escH(it.data.summary)}</p>
                            ${caDiscussLine(it.data)}
                            <div class="mt-4 pt-3 border-t border-gray-800 flex flex-wrap gap-2 justify-between items-center text-xs text-gray-400">
                                <span>收藏时间: ${shortDT(it.time)}</span>
                                <div class="flex items-center space-x-3">
                                    <button onclick="event.stopPropagation(); toggleWatch('project',${jsArg(it.id)})" class="text-rose-300 hover:text-rose-300 border border-rose-500/30 hover:border-rose-500/40 rounded-lg px-2.5 py-1 transition-colors"><i class="fa-regular fa-star mr-1"></i>取消关注</button>
                                    <span class="text-gray-300 font-medium">查看完整档案 &rarr;</span>
                                </div>
                            </div>
                        </div>` : `
                        <div onclick="openTokenDetail(${jsArg(it.id)})" class="bg-dark-800 border border-gray-700 rounded-lg p-5 hover:border-gray-600 transition-colors cursor-pointer">
                            <div class="flex justify-between items-start">
                                <div>
                                    <div class="font-bold text-white text-base" title="${escH(symName(it.data))}">${escH(symName(it.data))} <span class="text-xs font-mono bg-dark-700 px-2 py-0.5 rounded text-gray-300 ml-1">${escH(it.data.chain || '')}</span> ${whaleBadge(it.data)}</div>
                                    <div class="text-xs text-gray-400 mt-1">流动性: ${it.data.liquidity} · 较发现时 ${it.data.chgSinceFind}%</div>
                                </div>
                                <span class="text-xs bg-dark-700 text-gray-300 px-2.5 py-1 rounded-full font-mono">CA 资金追踪</span>
                            </div>
                            <p class="text-xs text-gray-300 mt-3 line-clamp-2">${escH(it.data.summary)}</p>
                            ${caDiscussLine(it.data)}
                            <div class="mt-4 pt-3 border-t border-gray-800 flex flex-wrap gap-2 justify-between items-center text-xs text-gray-400">
                                <span>收藏时间: ${shortDT(it.time)}</span>
                                <div class="flex items-center space-x-3">
                                    <button onclick="event.stopPropagation(); toggleWatch('token',${jsArg(it.id)})" class="text-rose-300 hover:text-rose-300 border border-rose-500/30 hover:border-rose-500/40 rounded-lg px-2.5 py-1 transition-colors"><i class="fa-regular fa-star mr-1"></i>取消关注</button>
                                    <span class="text-gray-300 font-medium">打开资金研究面板 &rarr;</span>
                                </div>
                            </div>
                        </div>`).join('')}
                    </div>`}
                `;
            } else if (currentTab === 'sources') {
                const sourcesData = (window.sourcesLive && window.sourcesLive.entries) || [
                    { name: 'GMGN 热门 / 热搜', type: 'CA 线 · 云端 Oracle 已接管', desc: 'gmgn_hot.py 双榜拉取 → 去重 → 有社媒 → 池龄 1~24h → 九道首判 → 落表推送', status: '快照', lastOk: '12-07 12:21:58', lastFail: '—', failStreak: 0, delay: '心跳未接', raw: 525, dedup: 448, found: 13, cross: 2, quota: '—' },
                    { name: 'Twitter List 监控', type: '项目线 · 约3000人名单', desc: '名单推文：首次提及 / 项目推荐 / 团队动态（未发币旁支进早期项目库）', status: '运行中', lastOk: '—', lastFail: '—', failStreak: 0, delay: '心跳未接', raw: 0, dedup: 0, found: 0, cross: 0, quota: '—' },
                    { name: 'TG 群监控', type: '项目+发币消息', desc: '监控群消息：新项目、测试网、公售、白名单、发币喊单', status: '运行中', lastOk: '—', lastFail: '—', failStreak: 0, delay: '心跳未接', raw: 0, dedup: 0, found: 0, cross: 0, quota: '—' },
                    { name: 'GitHub 发现（已停）', type: '项目线 · 代码监控', desc: '已停·无生产（2026-12-20 全停，数据归档）', status: '已停', lastOk: '—', lastFail: '—', failStreak: 0, delay: '心跳未接', raw: 0, dedup: 0, found: 0, cross: 0, quota: '—' }
                ];
                const running = sourcesData.filter(s => s.delay !== '心跳未接').length;
                const layerRows = ['GMGN热搜', 'X List', 'TG群', 'GitHub发现'].map(nm => {
                    const es = (_erLite().length && !(_erShardState.loaded.risk && _erShardState.loaded.old))
                        ? _erLite().map(a => _erLiteObj(a)).filter(o => (o.kind === 'token' || o.kind === 'project') && _erLiteBase(o) && o.src === nm)
                        : [...tokensData.filter(t => t.src === nm), ...projectsData.filter(p => p.sources === nm)];
                    return { nm, label: nm === 'GitHub发现' ? 'GitHub发现（已停·无生产）' : nm, g: es.filter(e => e.state === '观察').length, d: es.filter(e => e.state === '达标').length, j: es.filter(e => e.state === '精选').length }; // GitHub线2026-12-20全停,来源标签标注已停(2026-12-21)
                });
                container.innerHTML = `
                    <div class="flex items-center justify-between flex-wrap gap-x-3 gap-y-2">
                        <div>
                            <h2 class="text-xl font-bold text-white flex items-center flex-wrap gap-x-2 gap-y-1">
                                <span>数据来源运营台</span>
                                <span class="text-xs bg-emerald-500/10 text-emerald-300 px-2 py-0.5 rounded-full border border-emerald-500/30">${running} 有心跳 / ${sourcesData.length} 条线</span>
                            </h2>
                        </div>
                    </div>

${window.opsHtml || ''}

                    <details id="srcFoldLayer" class="src-fold bg-dark-800 border border-gray-800 rounded-lg p-4">
                        <summary class="src-sum"><i class="fa-solid fa-layer-group text-gray-300 mr-1.5"></i>层级分布 · ${layerRows.map(r => r.label + ' 观察' + r.g + '·精选' + r.j).join(' ｜ ')}<span class="src-more">点开看明细</span></summary>
                        <div class="text-xs text-gray-500 mt-2">当前上板（抓取层流水不进网页，在各线服务器库里）</div>
                        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 text-sm mt-2">
                            ${layerRows.map(r => `<div class="bg-dark-900 rounded-lg border border-gray-800 p-3"><div class="text-gray-200 font-bold text-sm">${r.label}</div><div class="text-gray-500 mt-1 font-mono">观察 ${r.g} · 精选 ${r.j}</div></div>`).join('')}
                        </div>
                    </details>

                    ${(window.sourcesLive || {}).funnelHtml || ''}

                    <details id="srcFoldSources" class="src-fold bg-dark-800 border border-gray-800 rounded-lg p-4">
                        <summary class="src-sum"><i class="fa-solid fa-network-wired text-gray-300 mr-1.5"></i>各线心跳 · ${running}/${sourcesData.length} 条线有心跳 · 今日新上板 ${sourcesData.reduce((a, x) => a + (x.found || 0), 0)}<span class="src-more">点开看各线明细</span></summary>
                    <div class="bg-dark-800 border border-gray-800 rounded-lg overflow-hidden overflow-x-auto shadow-lg overflow-x-auto mt-3">
                        <table class="w-full text-left border-collapse min-w-[900px]">
                            <thead>
                                <tr class="border-b border-gray-800 bg-dark-900/50 text-xs font-semibold text-gray-400 uppercase tracking-wider">
                                    <th class="py-3 px-3">来源</th>
                                    <th class="py-3 px-3">状态</th>
                                    <th class="py-3 px-3">最近成功</th>
                                    <th class="py-3 px-3">最近失败</th>
                                    <th class="py-3 px-3">轮询/延迟</th>
                                    <th class="py-3 px-4">原始量</th>
                                    <th class="py-3 px-3">去重后</th>
                                    <th class="py-3 px-4">今日新上板</th>
                                    <th class="py-3 px-3">多来源验证</th>
                                    <th class="py-3 px-3 text-right">额度</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-gray-800 text-xs">
                                ${sourcesData.map(s => `
                                    <tr class="hover:bg-dark-700/50 transition-colors">
                                        <td class="py-3 px-3">
                                            <div class="font-bold text-white text-sm">${s.name}</div>
                                            <div class="text-[10px] text-gray-500">${s.desc}</div>
                                        </td>
                                        <td class="py-3 px-3">
                                            <span class="flex items-center ${s.delay !== '心跳未接' ? 'text-emerald-300' : s.lastOk !== '—' ? 'text-gray-300' : 'text-gray-300'}">
                                                <span class="w-2 h-2 rounded-full ${s.delay !== '心跳未接' ? 'bg-emerald-500 animate-pulse' : s.lastOk !== '—' ? 'bg-gray-500' : 'bg-dark-700'} mr-1.5"></span>${s.delay !== '心跳未接' ? '运行中·有心跳' : s.lastOk !== '—' ? '心跳未接·历史快照' : '运行中·心跳未接'}
                                            </span>
                                        </td>
                                        <td class="py-3 px-3 font-mono ${s.delay !== '心跳未接' ? 'text-gray-300' : 'text-gray-500'}">${shortDT(s.lastOk)}</td>
                                        <td class="py-3 px-3 font-mono ${s.failStreak > 0 ? 'text-rose-300 font-bold' : s.lastFail === '—' ? 'text-gray-600' : 'text-gray-400'}">${shortDT(s.lastFail)}${s.failStreak > 0 ? ' ×' + s.failStreak : ''}</td>
                                        <td class="py-3 px-3 font-mono ${s.delay.includes('未接') ? 'text-gray-600' : 'text-gray-300'}">${s.delay}</td>
                                        <td class="py-3 px-3 font-mono text-gray-300 text-right">${s.raw || '—'}</td>
                                        <td class="py-3 px-3 font-mono text-gray-400 text-right">${s.dedup || '—'}</td>
                                        <td class="py-3 px-3 font-mono font-bold text-right ${s.found >= 5 ? 'text-emerald-300' : s.found > 0 ? 'text-gray-300' : 'text-gray-600'}">${s.found || '—'}</td>
                                        <td class="py-3 px-3 font-mono text-gray-300 text-right">${s.cross || '—'}</td>
                                        <td class="py-3 px-3 text-right font-mono ${s.quota === '—' ? 'text-gray-600' : parseFloat(s.quota) > 70 ? 'text-rose-300' : 'text-gray-300'}">${s.quota}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>

                    <div class="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                        <div class="bg-dark-800 border border-gray-800 rounded-lg p-4">
                            <div class="text-gray-400 mb-1"><i class="fa-solid fa-eye text-gray-300 mr-1"></i>心跳缺口</div>
                            <div class="text-white font-medium">${escH((window.sourcesLive || {}).heartbeatTitle || '四条线全部未接心跳')}</div>
                            <div class="text-gray-500 mt-1">${escH((window.sourcesLive || {}).heartbeatDesc || 'GMGN 已迁云端 Oracle（12-07 12:44 起接手，本机停在第 142 轮）；本页 GMGN 数字为迁移前最后一轮快照，接上报后自动转实时')}</div>
                        </div>
                        <div class="bg-dark-800 border border-gray-800 rounded-lg p-4">
                            <div class="text-gray-400 mb-1"><i class="fa-solid fa-filter text-emerald-300 mr-1"></i>${escH((window.sourcesLive || {}).funnelTitle || '末轮 CA 漏斗（快照）')}</div>
                            <div class="text-white font-mono">${escH((window.sourcesLive || {}).funnelNums || '525 → 448 → 339 → 63 → 13')}</div>
                            <div class="text-gray-500 mt-1">${escH((window.sourcesLive || {}).funnelSub || '原始 → 去重 → 有社媒 → 池龄达标 → 发币数≤3 · 12-07 12:21 本机第 142 轮 · 总表累计 61')}</div>
                        </div>
                        <div class="bg-dark-800 border border-gray-800 rounded-lg p-4">
                            <div class="text-gray-400 mb-1"><i class="fa-solid fa-clock-rotate-left text-gray-400 mr-1"></i>${escH((window.sourcesLive || {}).rhythmTitle || '本机末轮节奏')}</div>
                            <div class="text-white font-medium">${escH((window.sourcesLive || {}).rhythmMain || '5 分钟/轮 · 至 142 轮/日')}</div>
                            <div class="text-gray-500 mt-1">${escH((window.sourcesLive || {}).rhythmSub || '迁移前本机从 12-04 21:37 连跑至 12-07 12:21；云端重启后轮次从 1 重新计数，两串数字不可比')}</div>
                        </div>
                    </div>

                    </details>

                    <div class="bg-dark-800 border border-gray-800 rounded-lg p-4">
                        <div class="text-sm text-gray-300">业务规则（现行口径）已统一到 <button onclick="switchTab('rules')" class="underline decoration-gray-500 hover:text-white font-bold">「规则」页</button>（规则总册同步生成），本页不再硬编码，避免两处口径打架。</div>
                    </div>

                    <details id="srcFoldKw" class="src-fold bg-dark-800 border border-gray-800 rounded-lg p-4">
                        <summary class="src-sum"><i class="fa-solid fa-key text-gray-300 mr-1.5"></i>统一关键词库 · 强词 ${unifiedKeywords.length} 条 + 中词 ${unifiedKeywordsMid.length} 条<span class="src-more">点开看词表</span></summary>
                        <div class="text-xs text-gray-500 mt-2 mb-2.5">云端母本，List 与 TG 共用 · 宽松匹配：去空格、汉字数字等价</div>
                        <div class="flex flex-wrap gap-1.5">
                            ${unifiedKeywords.map(k => `<span class="px-2 py-0.5 rounded bg-dark-700 text-gray-200 border border-gray-700 font-mono text-[11px]">${k}</span>`).join('') || '<span class="text-gray-500 text-xs">词库未同步</span>'}
                        </div>
                        <div class="flex flex-wrap gap-1.5 mt-1.5">
                            ${unifiedKeywordsMid.map(k => `<span class="px-2 py-0.5 rounded bg-dark-700 text-gray-200 border border-gray-700 font-mono text-[11px]">${k}</span>`).join('')}
                        </div>
                        <div class="text-[10px] text-gray-500 mt-1">中词（叙事 / 时代词）：须再配一个动作词（上线 / launch / mint 等）同现才算命中；时代词每季度轮换</div>
                    </details>
                `;
            } else if (currentTab === 'home') {
                const _nowD = new Date();
                const _today = _nowD.getFullYear() + '-' + String(_nowD.getMonth() + 1).padStart(2, '0') + '-' + String(_nowD.getDate()).padStart(2, '0');
                const isToday = s => !!s && String(s).slice(0, 10) === _today;
                const fp = freshProjects(), ft = freshTokens();
                const _liteToday = _erLite().length ? _erLite().map(a => _erLiteObj(a)).filter(o => (o.kind === 'token' || o.kind === 'project') && o.xver === 1 && _erLiteBase(o) && isToday(o.time)) : null;
                const todayP = _liteToday ? _liteToday.filter(o => o.kind === 'project').length : baseProjects().filter(p => officialVerified(p) && isToday(p.firstSeen)).length;
                const todayT = _liteToday ? _liteToday.filter(o => o.kind === 'token').length : baseTokens().filter(t => officialVerified(t) && isToday(t.discoveredTime)).length;
                const serP = fp.filter(p => seriousScore(p) != null && seriousScore(p) >= 75);
                const _issuedP = earlyCaProjects(); const serT = [...ft, ..._issuedP].filter(t => seriousScore(t) != null && seriousScore(t) >= 75);
                const premAll = mergedUniverse().filter(e => e.xver === 1 && e.state === '精选');
                const premN = premAll.length;
                const premBuy = premAll.filter(e => { const x = e.kind === 'token' ? tokensData.find(t => t.id === e.id) : projectsData.find(q => q.id === e.id); const _d = decideOf(x); return !!_d && _d.premium.lane === '可买代币'; }).length;
                const earlyTodayP = fp.filter(p => isToday(p.firstSeen)).length;
                const earlyTodayT = ft.filter(t => isToday(t.discoveredTime)).length + _issuedP.filter(p => isToday(p.firstSeen)).length;
                const ops = (typeof opsData !== 'undefined' && opsData) ? opsData : null;
                const sentinelTxt = ops ? (ops.gateway_ok ? '网关可达' : '网关不可达') : '—';
                const sentinelSub = ops ? (pendingTxt() + (ops.ai_scores_at ? ' · 评分更新 ' + ops.ai_scores_at : '')) : '状态待同步';
                const rank = sortBySerious([...fp.map(p => ({ x: p, kind: 'project' })), ...ft.map(t => ({ x: t, kind: 'token' }))].filter(o => seriousScore(o.x) != null && seriousScore(o.x) >= 60).map(o => Object.assign({}, o.x, { _kind: o.kind }))).slice(0, 10);
                const cardCls = 'bg-dark-800 border border-gray-800 hover:border-gray-600 rounded-lg p-4 cursor-pointer transition-colors';
                const _crocAll = [...baseTokens().filter(t => officialVerified(t) && ['early', 'meme'].includes(tokenZone(t))).map(x => ({ x, kind: 'token' })), ...baseProjects().filter(p => officialVerified(p) && ['early', 'meme'].includes(projectZone(p))).map(x => ({ x, kind: 'project' }))].filter(o => { const d = decideOf(o.x); return d && d.align && d.align.av === 1 && !o.x.manualRisk && !o.x.manualOld; });
                const _bite = _crocAll.filter(o => decideOf(o.x).align.state === 'bite');
                const _wait = _crocAll.filter(o => decideOf(o.x).align.state === 'wait');
                const _cut = _crocAll.filter(o => decideOf(o.x).align.state === 'cut');
                const _legN = k => _crocAll.filter(o => decideOf(o.x).align.legs[k].ok).length;
                const _crocSum = (window.boardMeta && window.boardMeta.croc) || {};
                const _crocCard = (o, cls) => { const d = decideOf(o.x), a = d.align; const open = o.kind === 'token' ? `openTokenDetail(${jsArg(o.x.id)})` : `openProjectDetail(${jsArg(o.x.id)})`; const leg = k => `<span class="px-1.5 py-0.5 rounded border text-[10px] ${a.legs[k].ok ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/40' : 'bg-dark-700 text-gray-400 border-gray-600'}" title="${escH(a.legs[k].reason)}">${{ people: '人', money: '钱', timing: '时机' }[k]}${a.legs[k].ok ? '✓' : '✗'}</span>`; return `<div onclick="${open}" class="border ${cls} rounded-lg px-3 py-2 cursor-pointer"><div class="flex items-center gap-1.5 flex-wrap"><span class="font-bold text-white text-sm truncate">${escH(symName(o.x))}</span><span class="text-[10px] px-1.5 py-0.5 rounded bg-dark-700 text-gray-300 border border-gray-700">${o.kind === 'token' ? 'CA' : '项目'}·${escH(d.libLabel)}</span>${leg('people')}${leg('money')}${leg('timing')}${whaleBadge(o.x)}${axBadge(o.x)}<span class="ml-auto text-[11px] font-mono text-gray-400">AI ${o.x.reviewScore != null ? o.x.reviewScore : '—'} · 讨论 ${a.discuss != null ? a.discuss : '—'}人</span></div><div class="text-[11px] mt-1 ${a.state === 'bite' ? 'text-emerald-300 font-semibold' : a.state === 'cut' ? 'text-rose-300' : 'text-gray-300'}">${escH(a.label)}</div><div class="text-[10px] text-gray-500 mt-0.5 truncate">${escH(a.legs.people.reason)} · ${escH(a.legs.money.reason)} · ${escH(a.legs.timing.reason)}</div></div>`; };
                const _waitHead = _wait.slice(0, 5), _waitRest = _wait.slice(5, 20);
                const crocHtml = `<div class="er-croc border ${ _bite.length ? 'border-emerald-500/50 bg-emerald-500/5' : 'border-gray-700 bg-dark-800'} rounded-2xl p-4">
                    <div class="flex items-baseline gap-3 flex-wrap"><h3 class="text-sm font-bold text-white">🐊 鳄鱼等待看板</h3><span class="text-sm ${_bite.length ? 'text-emerald-300 font-bold' : 'text-gray-300'}">${_bite.length ? '能咬 ' + _bite.length + ' 个，人钱时机三对齐' : '今天能咬 0 个，没机会就不咬'} · 等待 ${_wait.length} 个 · 断尾 ${_cut.length} 个</span><span class="text-[11px] text-gray-500">讨论不足5人不进等待池 · 一期只上板记账不推TG</span></div>
                    <div class="grid grid-cols-3 gap-2 mt-3 text-center">
                        <div class="bg-dark-900/60 border border-gray-800 rounded-lg py-2"><div class="text-[11px] text-gray-400">人对齐（具名/社区+讨论≥5）</div><div class="text-lg font-mono font-bold text-white">${_legN('people')}<span class="text-xs text-gray-500">/${_crocAll.length}</span></div></div>
                        <div class="bg-dark-900/60 border border-gray-800 rounded-lg py-2"><div class="text-[11px] text-gray-400">钱对齐（庄/聪明钱+流动性≥$10K）</div><div class="text-lg font-mono font-bold text-white">${_legN('money')}<span class="text-xs text-gray-500">/${_crocAll.length}</span></div></div>
                        <div class="bg-dark-900/60 border border-gray-800 rounded-lg py-2"><div class="text-[11px] text-gray-400">时机对齐（早期+AI达线，能咬另需近6h触发）</div><div class="text-lg font-mono font-bold text-white">${_legN('timing')}<span class="text-xs text-gray-500">/${_crocAll.length}</span></div></div>
                    </div>
                    <div class="mt-3"><div class="text-xs font-bold ${_bite.length ? 'text-emerald-300' : 'text-gray-400'}">现在能咬（${_bite.length}）</div>${_bite.length ? `<div class="grid grid-cols-1 lg:grid-cols-2 gap-2 mt-1.5">${_bite.slice(0, 5).map(o => _crocCard(o, 'border-emerald-500/40 bg-emerald-500/5')).join('')}</div>` : '<div class="text-xs text-gray-500 mt-1">三腿没同时对齐，不拿等待的填空，继续潜伏。</div>'}</div>
                    ${_cut.length ? `<div class="mt-3"><div class="text-xs font-bold text-rose-300">断尾信号（${_cut.length}）</div><div class="grid grid-cols-1 lg:grid-cols-2 gap-2 mt-1.5">${_cut.slice(0, 5).map(o => _crocCard(o, 'border-rose-500/40 bg-rose-500/5')).join('')}</div></div>` : ''}
                    <div class="mt-3"><div class="text-xs font-bold text-gray-200">潜伏等待 · 只差一腿（${_wait.length}）</div>${_wait.length ? `<div class="grid grid-cols-1 lg:grid-cols-2 gap-2 mt-1.5">${_waitHead.map(o => _crocCard(o, 'border-gray-700 bg-dark-900/40')).join('')}</div>${_waitRest.length ? `<details class="mt-2"><summary class="text-xs text-gray-400 cursor-pointer">展开其余等待 ${_waitRest.length} 个</summary><div class="grid grid-cols-1 lg:grid-cols-2 gap-2 mt-1.5">${_waitRest.map(o => _crocCard(o, 'border-gray-700 bg-dark-900/40')).join('')}</div></details>` : ''}` : '<div class="text-xs text-gray-500 mt-1">等待池空：没有只差一腿的。</div>'}</div>
                    <div class="text-[11px] text-gray-500 mt-3">机会账本近14天：能咬 ${_crocSum.bite14 || 0} 次 · 等待转能咬 ${_crocSum.converted14 || 0} 次 · 断尾 ${_crocSum.cut14 || 0} 次 · 没咬过期 ${_crocSum.expired14 || 0} 次（跑满14天再评准不准）</div>
                </div>`;
                container.innerHTML = `
                    <div class="flex items-baseline gap-3 flex-wrap"><h2 class="text-xl font-bold text-white">今日简报</h2><span class="text-[11px] font-mono text-gray-500">数据 ${ops && ops.generated_at ? ops.generated_at : '—'} · ${pendingTxt()} · 新玩法重点盯 ${ops && ops.novelty_watch_count != null ? ops.novelty_watch_count : '—'} 条 · ${sentinelTxt}</span></div>
                    ${crocHtml}

                    <div class="er-home-stats grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div onclick="switchTab('projects')" class="${cardCls}">
                            <div class="text-xs text-gray-400">今日新增</div>
                            <div class="text-2xl font-mono font-bold text-white mt-2">${todayP + todayT}</div>
                            <div class="text-[11px] text-gray-500 mt-1">项目 ${todayP} · CA ${todayT}</div>
                        </div>
                        <div onclick="switchTab('projects')" class="${cardCls}">
                            <div class="text-xs text-gray-400">今日进早期</div>
                            <div class="text-2xl font-mono font-bold text-emerald-300 mt-2">${earlyTodayP + earlyTodayT}</div>
                            <div class="text-[11px] text-gray-500 mt-1">项目 ${earlyTodayP} · CA ${earlyTodayT}（早期共 ${fp.length + ft.length + _issuedP.length}，认真≥75 共 ${serP.length + serT.length}）</div>
                        </div>
                        <div onclick="switchTab('raw')" class="${cardCls}">
                            <div class="text-xs text-gray-400">精选</div>
                            <div class="text-2xl font-mono font-bold text-white mt-2">${premN}</div>
                            <div class="text-[11px] text-gray-500 mt-1">可买代币 ${premBuy} · 等发币 ${premN - premBuy}（须 AI≥60+复核）</div>
                        </div>
                        <div onclick="switchTab('sources')" class="${cardCls}">
                            <div class="text-xs text-gray-400">今日推送</div>
                            <div class="text-2xl font-mono font-bold text-white mt-2">${ops && ops.push_today != null ? ops.push_today : '—'}</div>
                            <div class="text-[11px] text-gray-500 mt-1">压住待补推 ${ops && ops.push_held != null ? ops.push_held : '—'} 条 · ${sentinelSub}</div>
                        </div>
                    </div>
                    <div class="bg-dark-800 border border-gray-800 rounded-lg overflow-hidden">
                        <div class="px-4 py-3 border-b border-gray-800 flex items-center justify-between">
                            <span class="text-sm font-bold text-white">早期认真榜</span>
                            <span class="text-[11px] text-gray-500">认真 ≥60 · 按认真分</span>
                        </div>
                        <div class="divide-y divide-gray-800/70">
                            ${rank.length ? rank.map(x => `
                            <div class="px-4 py-2.5 hover:bg-dark-700/50 cursor-pointer flex items-center gap-2" onclick="${x._kind === 'token' ? `openTokenDetail(${jsArg(x.id)})` : `openProjectDetail(${jsArg(x.id)})`}">
                                <span class="text-[10px] px-1.5 py-0.5 rounded bg-dark-700 text-gray-300 border border-gray-700 shrink-0">${x._kind === 'token' ? 'CA' : '项目'}</span>
                                <span class="text-sm font-bold text-white truncate" title="${escH(symName(x))}">${escH(symName(x))}</span>
                                ${seriousBadge(x)}${credBadge(x)}${whaleBadge(x)}${axBadge(x)}
                                <span class="ml-auto flex items-center gap-3 shrink-0">
                                    ${aiDualInline(x)}
                                    <span class="text-[11px] font-mono text-gray-500">${shortDT(x.discoveredTime || x.firstSeen || '')}</span>
                                </span>
                            </div>`).join('') : '<div class="er-empty m-3">暂无认真 ≥60 的早期条目。</div>'}
                        </div>
                    </div>
                    <details class="bg-dark-800 border border-gray-800 rounded-lg px-4 py-3"><summary class="text-sm font-bold text-white cursor-pointer">我们的原则 · 5要5不要（点开看）</summary>
                    <div class="mt-2">

                        <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1 text-sm text-gray-300 leading-relaxed">
                            <span>✓ 要真人讨论：早期项目/早期CA/MEME库近3次最高真人≥5人才推、才精选</span>
                            <span>✗ 不要发币集团：集团 / 开发者 / 金主 ≥3 不碰</span>
                            <span>✓ 要真新玩法/新发射台：早期项目只留真新玩法与新发射台</span>
                            <span>✗ 不要讨论不足5人：两次合格查都&lt;5人移出早期/MEME库（项目复评后判）</span>
                            <span>✓ 要真实资金进场：庄 / 聪明钱确认</span>
                            <span>✗ 不要匿名双无：无团队痕迹又无社区</span>
                            <span>✓ 要开发者具名或真实社区：选项目先看人</span>
                            <span>✗ 不要官网空壳概念站：没实质内容不算</span>
                            <span>✓ 要官网认真做工：认真做事做工好</span>
                            <span>✗ 不要老项目：只抓早期，超龄进老项目区</span>
                        </div>
                        <div class="text-xs text-gray-400 mt-2">宁缺毋滥，精选可以为 0。</div>
                    </div>
                                        </details>
                    <div class="bg-dark-800 border border-gray-700 rounded-lg px-4 py-3">
                        <div class="text-sm text-gray-200">这看板干嘛的：每天从几千个新项目新币里，<b class="text-white">把发币集团和垃圾拦在高风险区，只把认真做事的早期项目放进早期库</b>，精选是其中最严的一档。</div>
                        <details class="mt-2"><summary class="text-xs text-gray-300 cursor-pointer">看不懂黑话？点开小白词典</summary>
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1 mt-2 text-xs text-gray-400 leading-relaxed">
                            <span><b class="text-gray-200">集团</b>：同一伙人换钱包批量发币，基本是割韭菜，直接拦</span>
                            <span><b class="text-gray-200">族谱 / 庄家档</b>：查背后有没有庄家资金在玩，大庄=代表作赚≥$100万、中庄=$10万–<$100万、小庄=<$10万；早期/MEME/聪明钱/24小时内新币真查，无匹配=查过了赚钱钱包没对上已知庄家；高风险/老项目只匹配已有记录，匹配不上也显无匹配（未真查）；都不等于肯定没庄家，查询中=正在查不能当没庄家看</span>
                            <span><b class="text-gray-200">认真分</b>：官网做得认不认真，满分100，越高越靠谱</span>
                            <span><b class="text-gray-200">三轴分</b>：不能只有一个分数——产品分看东西、团队分看人、币价分看币的软指标，每轴0-100，短板轴红底；缺数据待核、未发币币价待核；短板门影子记账中暂不拦精选/推送</span>
                            <span><b class="text-gray-200">AI 首评 / 复评</b>：AI 先打分，1小时后再复核一遍防误判</span>
                            <span><b class="text-gray-200">池龄</b>：这个币上线交易多久了，超3天不算早期</span>
                            <span><b class="text-gray-200">聪明钱</b>：历史赚钱的钱包，他们在买什么</span>
                            <span><b class="text-gray-200">精选</b>：过全部硬闸+AI高分+有真金白银确认，宁缺毋滥</span>
                            <span><b class="text-gray-200">高风险</b>：被拦下的垃圾和集团币，标明原因不隐藏</span>
                            <span><b class="text-gray-200">新玩法</b>：以前没见过的机制模式，重点盯防</span>
                            <span><b class="text-gray-200">CA</b>：代币合约地址，买币认准这个别买错同名</span>
                        </div></details>
                    </div>
                `;
            } else if (currentTab === 'ai') {
                container.innerHTML = `
                    <div>
                        <h2 class="text-xl font-bold text-white flex items-center flex-wrap gap-x-2 gap-y-1">
                            <span>系统设置</span>
                            <span class="text-xs bg-dark-700 text-gray-400 px-2 py-0.5 rounded-full border border-gray-700">能力与范围</span>
                        </h2>
                    </div>

                    <div class="bg-dark-800 border border-gray-800 rounded-lg p-5 space-y-2.5">
                        <h3 class="text-sm font-bold text-white"><i class="fa-solid fa-triangle-exclamation text-rose-300 mr-1.5"></i>已移入高风险（手动移入 · 存本机浏览器）</h3>
                        ${Object.keys(manualRiskMap || {}).length ? Object.entries(manualRiskMap).map(([k, v]) => `
                            <div class="flex items-center justify-between bg-dark-900 border border-gray-800 rounded-lg px-3 py-2">
                                <span class="text-xs text-gray-300">${k.startsWith('token:') ? 'CA' : k.startsWith('grok:') ? 'Grok' : '项目'} · ${escH(v.name || '')} <span class="text-gray-600 font-mono text-[10px]">${shortDT(v.at || '')}</span></span>
                                <button onclick="restoreFromRisk(${jsArg(k)})" class="text-xs bg-dark-700 hover:bg-dark-600 text-gray-300 hover:text-white px-2.5 py-1 rounded transition-colors shrink-0 ml-2">移回原库</button>
                            </div>`).join('') : '<div class="er-empty">暂无手动移入条目。在项目 / CA 详情页点「移到高风险」后会出现在这里，也会出现在左侧「高风险」里。</div>'}
                    </div>

                    <div class="bg-dark-800 border border-gray-800 rounded-lg p-5 space-y-2.5">
                        <h3 class="text-sm font-bold text-white"><i class="fa-solid fa-box-archive text-gray-300 mr-1.5"></i>已移入老项目（手动移入 · 存本机浏览器）</h3>
                        ${Object.keys(manualOldMap || {}).length ? Object.entries(manualOldMap).map(([k, v]) => `
                            <div class="flex items-center justify-between bg-dark-900 border border-gray-800 rounded-lg px-3 py-2">
                                <span class="text-xs text-gray-300">${k.startsWith('token:') ? 'CA' : '项目'} · ${escH(v.name || '')} <span class="text-gray-600 font-mono text-[10px]">${shortDT(v.at || '')}</span></span>
                                <button onclick="restoreFromOld(${jsArg(k)})" class="text-xs bg-dark-700 hover:bg-dark-600 text-gray-300 hover:text-white px-2.5 py-1 rounded transition-colors shrink-0 ml-2">移回原库</button>
                            </div>`).join('') : '<div class="er-empty">暂无手动移入老项目条目。在项目 / CA 详情页点「移到老项目」后会出现在这里，也会出现在左侧「老项目」里。</div>'}
                    </div>

                    <div class="bg-dark-800 border border-gray-800 rounded-lg p-5 space-y-2.5">
                        <h3 class="text-sm font-bold text-white"><i class="fa-solid fa-rotate-left text-emerald-300 mr-1.5"></i>已手动捞回原库（存本机浏览器）</h3>
                        ${Object.keys(manualKeepMap || {}).length ? Object.entries(manualKeepMap).map(([k, v]) => `
                            <div class="flex items-center justify-between bg-dark-900 border border-gray-800 rounded-lg px-3 py-2">
                                <span class="text-xs text-gray-300">${k.startsWith('token:') ? 'CA' : '项目'} · ${escH(v.name || '')} <span class="text-gray-600 font-mono text-[10px]">${shortDT(v.at || '')}</span></span>
                                <button onclick="unkeepItem(${jsArg(k)})" class="text-xs bg-dark-700 hover:bg-dark-600 text-gray-300 hover:text-white px-2.5 py-1 rounded transition-colors shrink-0 ml-2">取消捞回</button>
                            </div>`).join('') : '<div class="er-empty">暂无捞回条目。在高风险里点开被规则判入的条目，详情页点「移回原库（捞回早期库）」后会出现在这里。</div>'}
                    </div>

                    <div class="bg-dark-800 border border-gray-800 rounded-lg p-5 space-y-2.5">
                        <h3 class="text-sm font-bold text-white"><i class="fa-solid fa-scale-balanced text-gray-400 mr-1.5"></i>AI 评分规则</h3>
                        <div class="text-sm text-gray-300">现行口径见 <button onclick="switchTab('rules')" class="underline decoration-gray-500 hover:text-white font-bold">「规则」页</button> §4（AI 评分三维）与 §11（精选门槛）；旧《AI 评分规则总览》（12-01，硬 5＋软 13）已废除，不再在此展示。</div>
                    </div>

                    <div class="bg-dark-800 border border-gray-800 rounded-lg p-5 space-y-3">
                        <h3 class="text-sm font-bold text-white"><i class="fa-solid fa-bullseye text-emerald-300 mr-1.5"></i>监控范围</h3>
                        <p class="text-xs text-gray-400">项目与新玩法分开建档：一个项目可关联多个玩法，一个玩法可被多个项目采用（发现玩法在不同生态扩散时才能提前预警）。</p>
                        <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <label class="flex items-start space-x-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${SCOPE === 'both' ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-gray-700 bg-dark-900 hover:border-gray-600'}">
                                <input type="radio" name="scope" value="both" ${SCOPE === 'both' ? 'checked' : ''} onchange="setScope('both')" class="mt-0.5 accent-emerald-500">
                                <span><span class="text-sm font-bold text-white block">项目 + 新玩法</span><span class="text-[11px] text-gray-400">推荐。独立追踪新机制、新发射玩法、积分激励</span></span>
                            </label>
                            <label class="flex items-start space-x-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${SCOPE === 'projects' ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-gray-700 bg-dark-900 hover:border-gray-600'}">
                                <input type="radio" name="scope" value="projects" ${SCOPE === 'projects' ? 'checked' : ''} onchange="setScope('projects')" class="mt-0.5 accent-emerald-500">
                                <span><span class="text-sm font-bold text-white block">只做早期项目</span><span class="text-[11px] text-gray-400">集中发现项目，暂不建独立玩法档案</span></span>
                            </label>
                            <label class="flex items-start space-x-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${SCOPE === 'tag' ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-gray-700 bg-dark-900 hover:border-gray-600'}">
                                <input type="radio" name="scope" value="tag" ${SCOPE === 'tag' ? 'checked' : ''} onchange="setScope('tag')" class="mt-0.5 accent-emerald-500">
                                <span><span class="text-sm font-bold text-white block">玩法作项目标签</span><span class="text-[11px] text-gray-400">不建玩法库，开发最简但扩散难发现</span></span>
                            </label>
                        </div>
                    </div>

                    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div class="bg-dark-800 border border-gray-800 rounded-lg p-5 space-y-3">
                            <h3 class="text-sm font-bold text-white"><i class="fa-solid fa-diagram-project text-gray-400 mr-1.5"></i>评分口径（只读）</h3>
                            <p class="text-xs text-gray-400">单一事实原则：看板只展示不算数。评分按「规则」页 §4 三维口径由云端评分管线产出，改动必须同步记《规则变更记录》——此处不提供任何可改分入口，防止口径漂移。</p>
                            <div class="space-y-2.5 pt-1">
                                <div class="flex justify-between items-center text-xs"><span class="text-gray-300">结论线</span><span class="font-mono text-gray-300">&lt;60 观察 · 60+ 精选（Ava 定版线）</span></div>
                                <div class="flex justify-between items-center text-xs"><span class="text-gray-300">AI 评分 · 三维合成</span><span class="font-mono text-gray-300">真实度 45 / 资金·进展 35 / 新鲜度 20</span></div>
                                <div class="flex justify-between items-center text-xs"><span class="text-gray-300">三轴分（2026-12-19 Ava：不能只有一个分数）</span><span class="font-mono text-gray-300">产品/团队/币价各0-100 · 短板轴红底 · 缺数据待核 · 未发币币价待核</span></div>
                                <div class="flex justify-between items-center text-xs"><span class="text-gray-300">三轴短板门</span><span class="font-mono text-gray-300">影子记账中（任一轴&lt;50或待核只记账），不拦精选/推送/分区，两周对账拍板</span></div>
                                <div class="flex justify-between items-center text-xs"><span class="text-gray-300">硬规则</span><span class="font-mono text-gray-300">造假一票否决 · 真实度 &lt;40 总分封顶 59</span></div>
                                <div class="flex justify-between items-center text-xs"><span class="text-gray-300">to70 封顶</span><span class="font-mono text-gray-300">已废止（2026-12-11 Ava 定，70+ 按分数显示）</span></div>
                                <div class="flex justify-between items-center text-xs"><span class="text-gray-300">CA 首判定位</span><span class="font-mono text-emerald-300">只当造假硬闸，不决定层级（逐项见 CA 抽屉）</span></div>
                            </div>
                        </div>

                        <div class="bg-dark-800 border border-gray-800 rounded-lg p-5 space-y-3">
                            <h3 class="text-sm font-bold text-white"><i class="fa-solid fa-server text-emerald-300 mr-1.5"></i>AI 评述管线（只读）</h3>
                            <p class="text-xs text-gray-400">AI 简评与首判结论由云端管线生成，随数据文件一起下发；本静态页<b class="text-gray-200">不接收、不保存任何 API Key</b>，也不从浏览器直接请求模型。</p>
                            <div class="space-y-2 text-xs pt-1">
                                <div class="flex items-center justify-between bg-dark-900 rounded-lg px-3 py-2 border border-gray-800"><span class="text-gray-300"><i class="fa-solid fa-clock text-emerald-300 mr-1.5"></i>分析频率</span><span class="font-mono text-gray-400">跟随云端脚本轮询（约 5 分钟/轮）</span></div>
                                <div class="flex items-center justify-between bg-dark-900 rounded-lg px-3 py-2 border border-gray-800"><span class="text-gray-300"><i class="fa-solid fa-file-shield text-emerald-300 mr-1.5"></i>下发内容</span><span class="font-mono text-gray-400">首判逐项 + 结论 + AI 简评 + 实时快照</span></div>
                                <div class="flex items-center justify-between bg-dark-900 rounded-lg px-3 py-2 border border-gray-800"><span class="text-gray-300"><i class="fa-solid fa-key text-rose-300 mr-1.5"></i>Key 管理</span><span class="font-mono text-gray-400">仅存云端 VPS，本页无此入口</span></div>
                            </div>
                        </div>
                    </div>

                    <div class="bg-dark-800 border border-gray-700 rounded-lg p-4 text-xs text-gray-300 leading-relaxed">
                        <i class="fa-solid fa-circle-info mr-1"></i>
                        <b>说明：</b>本页为线上实时版：数据由四线云端脚本每 5 分钟构建下发，AI 评分与简评由云端管线生成。风险提示：AI 评分只做初筛，不构成投资建议，最终决策请人工核对链上数据。
                    </div>
                `;
            } else if (currentTab === 'eqn' || currentTab === 'vanity' || currentTab === 'news') {
                container.innerHTML = _erLibRender(currentTab); _erLibCardify(); _erLibEnsure(currentTab);
            } else if (currentTab === 'gmgnws') {
                container.innerHTML = '';
                _gwHolder.style.display = 'block';
                if (!document.getElementById('gmgnWsFrame')) {
                    _gwHolder.innerHTML = '<iframe id="gmgnWsFrame" src="https://board.sheng.hidns.vip/gmgn-ws.html" title="KOL推特帧" style="width:100%;height:calc(100vh - 150px);min-height:520px;border:1px solid #1f2937;border-radius:10px;background:#0d1117"></iframe>';
                }
            } else if (currentTab === 'xkitlib') {
                container.innerHTML = renderXkitLib();
            } else if (currentTab === 'track') {
                container.innerHTML = renderTrack();
            } else if (currentTab === 'status') {
                container.innerHTML = renderStatus();
            } else if (currentTab === 'rules') {
                container.innerHTML = window.RULES_HTML ? '<div class="er-rules-wrap">' + window.RULES_HTML + '</div>' : '<div class="text-[11px] text-gray-500 py-2">规则内容暂时没加载出来，稍后自动重试；故障详情见「状态 / 更新日志」页。</div>';
            } else if ('alllib' === currentTab && !_erLiteReady()) { // lite未到只显加载中占位
                container.innerHTML = _erLiteLoadingHtml('全量库'); _erEnsureLite();
            } else if (currentTab === 'alllib') {
                const all = alllibRows();
                const q = (filters.q || '').trim();
                const quick = window._alllibQuick || 'all';
                let list = q ? all.filter(r => matchQuery(r.x) || r.lib.includes(q) || r.src.includes(q)).sort((a, b) => searchRank(a.x, q) - searchRank(b.x, q) || String(b.time).localeCompare(String(a.time))) : all;
                if (quick === 'new') list = list.filter(r => _isNewSince(r.time, 'alllib'));
                else if (quick === 'hot5') list = list.filter(r => r.tag && r.tag.discuss != null && r.tag.discuss >= 5);
                const libCnt = {}; all.forEach(r => { libCnt[r.lib] = (libCnt[r.lib] || 0) + 1; });
                const libOrder = ['精选', '早期项目', '早期CA', 'MEME库', '观察等待', '高风险', '老项目', '待核'];
                Object.keys(libCnt).forEach(lib => { if (!libOrder.includes(lib)) libOrder.push(lib); });
                const archivedN = _erLite().length ? _erLiteCounts().archived : 0;
                const newN = all.filter(r => _isNewSince(r.time, 'alllib')).length;
                const shown = list.slice(0, (q || quick !== 'all') ? list.length : pageState.alllib);
                let dividerDone = false;
                const rowHtml = shown.map(r => {
                    const isNew = _isNewSince(r.time, 'alllib');
                    let div = '';
                    if (!q && quick === 'all' && !dividerDone && !isNew && newN > 0) {
                        dividerDone = true;
                        div = '<tr><td colspan="6" class="py-1.5 px-3 text-center text-[11px] text-gray-500 border-y border-dashed border-gray-700">— 上次看到这里 · 上面是新进 ' + newN + ' 条 —</td></tr>';
                    }
                    return div + `
                                    <tr data-er-anchor="${r.kind}:${escH(r.x.id)}" class="hover:bg-dark-700/50 transition-colors align-top cursor-pointer" onclick="${r.kind === 'token' ? `openTokenDetail(${jsArg(r.x.id)})` : `openProjectDetail(${jsArg(r.x.id)})`}">
                                        <td class="py-2.5 px-3 whitespace-nowrap"><span class="text-[11px] text-gray-300 font-mono">${shortDT(r.time)}</span></td>
                                        <td class="py-2.5 px-3"><span class="font-bold text-white" title="${escH(symName(r))}">${escH(symName(r))}</span>${isNew ? '<span class="er-new-badge">新进</span>' : ''}${r.chain ? ` <span class="font-mono bg-dark-700 text-gray-300 px-1.5 py-0.5 rounded text-[10px]">${escH(r.chain)}</span>` : ''}</td>
                                        <td class="py-2.5 px-3 whitespace-nowrap"><span class="text-xs text-gray-300">${escH(r.src)}</span></td>
                                        <td class="py-2.5 px-3 whitespace-nowrap">${alllibLibBadge(r.lib)}</td>
                                        <td class="py-2.5 px-3">${alllibTagsHtml(r)}</td>
                                        <td class="py-2.5 px-3 whitespace-nowrap text-xs">${alllibLinkHtml(r)}</td>
                                    </tr>`;
                }).join('');
                const qBtn = (v, lab) => `<button onclick="window._alllibQuick='${v}';renderContent()" class="px-3 py-1.5 rounded-lg text-xs font-medium ${quick === v ? 'bg-indigo-600 text-white' : 'bg-dark-700 text-gray-300 hover:text-white'}">${lab}</button>`;
                container.innerHTML = `
                    <div class="flex items-center justify-between flex-wrap gap-x-3 gap-y-2">
                        <div>
                            <h2 class="text-xl font-bold text-white flex items-center flex-wrap gap-x-2 gap-y-1">
                                <span>全量库</span>
                                <span class="text-xs bg-dark-700 text-gray-300 px-2 py-0.5 rounded-full border border-gray-700">${q ? '搜索命中 ' + list.length + ' / 共 ' + all.length + ' 条' : '共 ' + all.length + ' 条（不含已清除 ' + archivedN + ' 条）'}</span>
                            </h2>
                            <div class="flex items-center flex-wrap gap-1.5 mt-1.5">${libOrder.map(lib => `<span class="text-[11px] text-gray-400">${alllibLibBadge(lib)} ${libCnt[lib] || 0}</span>`).join('')}<span class="text-[11px] text-gray-500">上板时间倒序 · 点整行看详情 · 搜索框可按名称/简称/域名/X账号/CA过滤</span></div>
                            <div class="flex items-center gap-1.5 mt-2">${qBtn('all', '全部')}${qBtn('new', '只看新进' + (newN ? ' ' + newN : ''))}${qBtn('hot5', '讨论真≥5')}</div>
                        </div>
                    </div>
                    <div class="bg-dark-800 border border-gray-800 rounded-lg overflow-hidden overflow-x-auto shadow-lg">
                        <table class="w-full text-left border-collapse min-w-[1040px]">
                            <thead>
                                <tr class="border-b border-gray-800 bg-dark-900/50 text-xs font-semibold text-gray-400 uppercase tracking-wider">
                                    <th class="py-3 px-3">抓取·上板时间</th>
                                    <th class="py-3 px-3">项目名称</th>
                                    <th class="py-3 px-3">来源线</th>
                                    <th class="py-3 px-3">现在哪个库</th>
                                    <th class="py-3 px-3 whitespace-nowrap">标签（推特讨论·族谱·集团·AI）</th>
                                    <th class="py-3 px-3">链接</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-gray-800 text-sm">
                                ${list.length === 0 ? emptyRow(6, q ? '没找到「' + escH(q) + '」。换个短一点的词试试；名称/简称/域名/X账号输入 2 个字母以上就能搜。' : quick === 'new' ? '自上次看到以来没有新进条目。' : quick === 'hot5' ? '暂时没有讨论真人 ≥5 的条目。' : '暂无条目') : rowHtml + moreBar('alllib', list.length, (q || quick !== 'all') ? list.length : pageState.alllib, 6)}
                            </tbody>
                        </table>
                    </div>
                `;
            } else {
                container.innerHTML = `
                    <div class="flex items-center justify-between flex-wrap gap-x-3 gap-y-2">
                        <h2 class="text-xl font-bold text-white">未知模块</h2>
                    </div>
                    <div class="er-empty er-empty-lg">
                        <i class="fa-solid fa-compass text-4xl mb-3"></i>
                        <p>页面（${currentTab}）不存在，请从左侧导航选择。</p>
                    </div>
                `;
            }
            try { enhanceMobileCards(); } catch (e) {}
        }

        function mSlotOf(label) {
            if (!label || label === '#') return 'skip';
            if (label === '名称' || label.indexOf('名称 /') === 0 || label.indexOf('项目名称') >= 0) return 'head';
            if (label.indexOf('资金') >= 0 || label.indexOf('市值') >= 0) return 'money';
            if (label.indexOf('首判') >= 0 || label.indexOf('首评') >= 0) return 'verdict';
            if (label.indexOf('评分') >= 0 || label === '认真' || label === '族谱') return 'verdict';
            if (label.indexOf('抓取') >= 0 || label.indexOf('创建时间') >= 0) return 'meta';
            if (label === '日期' || label === '时间' || label === '来源' || label === '原文') return 'meta';
            if (label.indexOf('推送状态') >= 0) return 'meta';
            if (label.indexOf('哪个库') >= 0 || label === '链接' || label.indexOf('标签') >= 0) return 'meta';
            if (label.indexOf('简介') >= 0 || label === '简评') return 'body';
            return 'more';
        }

        function buildMobileCard(tr, heads) {
            const tds = tr.querySelectorAll('td');
            const parts = [];
            tds.forEach(function (td, i) {
                const label = heads[i] || '';
                const slot = mSlotOf(label);
                if (slot !== 'skip') parts.push({ slot: slot, label: label, html: td.innerHTML });
            });
            if (!parts.length) return null;
            if (!parts.some(function (p) { return p.slot === 'head'; })) {
                let j = parts.findIndex(function (p) { return p.slot === 'more'; });
                if (j < 0) j = 0;
                parts[j].slot = 'head';
            }
            const by = function (s) { return parts.filter(function (p) { return p.slot === s; }); };
            const head = by('head')[0];
            const meta = by('meta'), verdict = by('verdict'), more = by('more');
            const money = by('money')[0], body = by('body')[0], actions = by('actions')[0];
            let h = '';
            if (head) h += '<div class="m-card-head">' + head.html + '</div>';
            if (meta.length) h += '<div class="m-card-meta">' + meta.map(function (p) { return p.html; }).join('') + '</div>';
            if (money) h += '<div class="m-card-money">' + money.html + '</div>';
            if (verdict.length) h += '<div class="m-card-verdict">' + verdict.map(function (p) { return p.html; }).join('') + '</div>';
            if (body) h += '<div class="m-card-body">' + body.html + '</div>';
            if (more.length) h += '<div class="m-card-more hidden">' + more.map(function (p) { return '<div class="m-sec"><div class="m-sec-label">' + escH(p.label) + '</div>' + p.html + '</div>'; }).join('') + '</div>';
            h += '<div class="m-card-foot" onclick="event.stopPropagation()">' + (actions ? '<div>' + actions.html + '</div>' : '') + (more.length ? '<button class="m-expand-btn" onclick="toggleCardMore(this)">展开 ▾</button>' : '') + '</div>';
            const card = document.createElement('div');
            card.className = 'm-card';
            card.innerHTML = h;
            const oc = tr.getAttribute('onclick');
            if (oc) card.setAttribute('onclick', oc);
            return card;
        }

        function toggleCardMore(btn) {
            event.stopPropagation();
            const card = btn.closest('.m-card');
            const m = card ? card.querySelector('.m-card-more') : null;
            if (!m) return;
            m.classList.toggle('hidden');
            btn.textContent = m.classList.contains('hidden') ? '展开 ▾' : '收起 ▴';
        }

        function enhanceMobileCards() {
            const wrap = document.getElementById('tabContent');
            if (!wrap) return;
            wrap.querySelectorAll('table').forEach(function (tbl) {
                if (tbl.classList.contains('demo-table')) return;
                if (tbl.closest('[data-no-mcards]')) return;
                const host = tbl.closest('.overflow-x-auto');
                if (!host || host.dataset.mcards) return;
                const heads = Array.from(tbl.querySelectorAll('thead th')).map(function (th) { return th.textContent.trim(); });
                const cards = document.createElement('div');
                cards.className = 'm-cards';
                let built = 0;
                tbl.querySelectorAll('tbody tr').forEach(function (tr) {
                    const tds = tr.querySelectorAll('td');
                    if (!tds.length) return;
                    if (tds.length === 1 && tds[0].hasAttribute('colspan')) {
                        if (!tds[0].textContent.trim()) return;
                        const d = document.createElement('div');
                        d.className = tr.querySelector('button[onclick*="showMore"]') ? 'm-morebar' : 'm-grouphead';
                        d.innerHTML = tds[0].innerHTML;
                        cards.appendChild(d); built++;
                        return;
                    }
                    const c = buildMobileCard(tr, heads);
                    if (c) { cards.appendChild(c); built++; }
                });
                if (built) { host.dataset.mcards = '1'; host.after(cards); }
            });
        }

        function syncTabbar(tab) {
            document.querySelectorAll('#mTabbar button[data-tab]').forEach(function (b) {
                b.classList.toggle('on', b.getAttribute('data-tab') === tab);
            });
        }

        function openMoreSheet() {
            ['Raw', 'Projects', 'Tokens', 'Meme', 'Risk', 'Old', 'Alllib', 'Xkit', 'Mobai', 'Grok', 'Chain'].forEach(function (k) {
                const s = document.getElementById('navBadge' + k);
                const d = document.getElementById('mBadge' + k);
                if (s && d) d.textContent = s.textContent;
            });
            document.getElementById('mMoreSheet').classList.add('open');
        }

        function closeMoreSheet() {
            document.getElementById('mMoreSheet').classList.remove('open');
        }

        function mGo(tab) { closeMoreSheet(); switchTab(tab); }

        document.addEventListener('DOMContentLoaded', function () { syncTabbar(currentTab); });

        function toggleTokenInline(id) {
            const t = tokensData.find(item => item.id === id);
            if (!t) return;
            closeDrawer();
            if (expandedTokenId === id) { expandedTokenId = null; try { localStorage.removeItem('er_detail'); } catch (e) {} }
            else { expandedTokenId = id; currentSelectedItem = t; currentKind = 'token'; try { localStorage.setItem('er_detail', 'token:' + id); } catch (e) {} }
            renderContent();
        }
        function tokenInlineDetailRow(t) {
            return `<tr class="bg-dark-900/60"><td colspan="11" class="px-2.5 py-1.5">
                <div class="er-detail-wide w-full">
                    <div class="er-detail-body text-gray-300">${tokenDetailHtml(t, true)}</div>
                </div>
            </td></tr>`;
        }
        function toggleProjectInline(id) {
            const p = projectsData.find(item => item.id === id);
            if (!p) return;
            closeDrawer();
            if (expandedProjectId === id) { expandedProjectId = null; try { localStorage.removeItem('er_detail'); } catch (e) {} }
            else { expandedProjectId = id; currentSelectedItem = p; currentKind = 'project'; try { localStorage.setItem('er_detail', 'project:' + id); } catch (e) {} }
            renderContent();
        }
        function projectInlineDetailRow(p) {
            return `<tr class="bg-dark-900/60"><td colspan="11" class="px-2.5 py-1.5">
                <div class="er-detail-wide w-full">
                    <div class="er-detail-body text-gray-300">${projectDetailHtml(p, true)}</div>
                </div>
            </td></tr>`;
        }
        function drawerPills(links) {
            const cls = "px-3 py-1.5 bg-dark-700 hover:bg-dark-600 rounded-lg text-xs text-gray-200 flex items-center space-x-1.5 border border-gray-800";
            return `<div class="flex items-center pb-4 border-b border-gray-800 flex-wrap gap-2">` +
                links.filter(Boolean).map(l => `<a href="${safeHref(l.href)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" class="${cls}"><i class="${l.icon}"></i><span>${l.label}</span></a>`).join('') + `</div>`;
        }
        function drawerSection(num, title, inner, note) {
            return `<div class="space-y-2"><h4 class="text-xs font-mono uppercase text-gray-300 tracking-wider">${num} / ${title}${note ? ` <span class="normal-case text-gray-500">· ${note}</span>` : ''}</h4>${inner}</div>`;
        }
        function drawerCard(inner, extraCls) {
            return `<div class="bg-dark-900 rounded-lg border border-gray-800 p-3.5 space-y-2 text-xs ${extraCls || ''}">${inner}</div>`;
        }
        function kvRow(label, valueHtml) {
            return `<div class="flex justify-between items-start"><span class="text-gray-400">${label}</span><span class="font-mono text-gray-200 text-right max-w-[260px]">${valueHtml}</span></div>`;
        }
        function conclusionBox(fact, guess, todo) {
            return drawerCard(`
                <div><span class="text-gray-300 font-mono mr-1">事实</span><span class="text-gray-200">${fact}</span></div>
                <div><span class="text-gray-300 font-mono mr-1">推断</span><span class="text-gray-200">${guess}</span></div>
                <div><span class="text-gray-300 font-mono mr-1">待核实</span><span class="text-gray-300">${todo}</span></div>
            `, 'bg-dark-800 border-gray-700 space-y-2.5');
        }
        function timelineItem(label, time, sub, dotCls) {
            return `<div class="relative pl-4"><div class="absolute -left-[17px] top-1.5 w-2 h-2 rounded-full ${dotCls || 'bg-gray-500'}"></div><div class="text-xs font-mono text-gray-300">${noYear(label)}${time ? ` <span class="text-gray-400">${noYear(time)}</span>` : ''}</div>${sub ? `<div class="text-xs text-gray-300 mt-0.5">${sub}</div>` : ''}</div>`;
        }
        function timelineWrap(items) {
            return `<div class="space-y-2.5 pl-2 border-l-2 border-gray-700">${items}</div>`;
        }

        function openProjectDetail(id) {
            const p = projectsData.find(item => item.id === id);
            if (!p) { _erEnsureItemShard('project', id).then(ok => { if (ok) openProjectDetail(id); }); return; }
            if (currentKind === 'project' && currentSelectedItem && currentSelectedItem.id === id && !document.getElementById('detailDrawer').classList.contains('translate-x-full')) { closeDrawer(); return; }
            currentSelectedItem = p;
            currentKind = 'project';
            try { localStorage.setItem('er_detail', 'project:' + id); } catch (e) {}
            updateWatchlistBtn();
            document.getElementById('drawerBadge').className = "px-2.5 py-1 text-xs rounded-full font-mono bg-dark-700 text-gray-300 border border-gray-700 shrink-0";
            document.getElementById('drawerBadge').innerText = "早期项目档案";
            document.getElementById('drawerTitle').innerText = symName(p);
            document.getElementById('externalLinkBtn').href = p.website || '#';
            document.getElementById('drawerBody').innerHTML = conclusionLine(p) + marketingBadge(p) + premiumBlockBadge(p) + observeBadge(p) + projectDetailHtml(p);
            document.getElementById('detailDrawer').classList.remove('translate-x-full');
        }
        function projectDetailHtml(p, inline) {
            let secNo = 0;
            const sec = (title, inner, note) => drawerSection(String(++secNo).padStart(2, '0'), title, inner, note);
            const detailFoot = inline ? `<div class="er-detail-foot"><span class="er-foot-badge">早期项目档案</span><span class="er-foot-name" title="${escH(symName(p))}">${escH(symName(p))}</span><button onclick="event.stopPropagation(); toggleWatch('project',${jsArg(p.id)})" class="bg-dark-700 hover:bg-dark-600 text-gray-200 rounded-md font-medium transition-colors whitespace-nowrap"><i class="fa-${inWatchlist('project', p.id) ? 'solid' : 'regular'} fa-star text-gray-300"></i> ${inWatchlist('project', p.id) ? '已关注' : '加入关注'}</button>${p.website ? `<a href="${safeHref(p.website)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" class="bg-indigo-600 hover:bg-indigo-700 text-white rounded-md font-medium transition-colors whitespace-nowrap">原始链接 <i class="fa-solid fa-arrow-up-right-from-square"></i></a>` : ''}<button onclick="event.stopPropagation(); toggleProjectInline(${jsArg(p.id)})" title="收起 (Esc)" class="text-gray-400 hover:text-white rounded-md hover:bg-dark-700 transition-colors whitespace-nowrap">收起 ▴</button></div>` : '';
            const identitySec = sec('身份可信', drawerCard(`
                    ${kvRow('认真分', seriousBadge(p) || '认真待核')}
                    ${p.cred ? kvRow('可信度', p.cred.pending ? '可信待核' : `<span class="font-mono font-bold">${p.cred.score}</span>（开发者 ${p.cred.dev}/50 · 社交圈 ${p.cred.social}/50）`) : kvRow('可信度', '创始人/社交 未复盘（沉淀条目不复盘，或官方号/仓库待补齐）')}
                    ${p.cred && p.cred.dev_class ? kvRow('开发者分类', `<span class="text-gray-200">${escH(p.cred.dev_class)}</span>`) : ''}
                    ${p.cred && p.cred.social_class ? kvRow('社交圈分类', `<span class="text-gray-200">${escH(p.cred.social_class)}</span>`) : ''}
                    ${p.cred && p.cred.founder ? kvRow('创始人/账号名', `<span class="text-gray-300">${escH(p.cred.founder)}</span>`) : ''}
                    ${p.cred && p.cred.basis ? kvRow('可信依据', `<span class="text-gray-400 text-[11px]">${escH(p.cred.basis)}</span>`) : ''}
                    ${kvRow('所属赛道', `<span class="text-gray-200">${escH(catNorm(p.category))}</span>`)}
                    ${p.type ? kvRow('项目分类', `<span class="text-gray-300">${escH(p.type)}</span>`) : ''}
                    ${kvRow('所属链', `<span class="text-gray-200">${escH(p.chain || '—')}</span>`)}
                    ${kvRow('项目阶段', `<span class="text-emerald-300">${escH(p.stage || '—')}${' · ' + escH(decideState(p))}</span>`)}
                    ${kvRow('创建时间', p.createdAt ? `${p.createdAt.slice(5, 10)}${p.createdBasis ? '（' + escH(p.createdBasis) + '）' : ''}` : '年龄待核')}
                    ${(p.domainAgeDays != null && p.domainAgeDays !== '') ? kvRow('域名年龄', p.domainAgeDays + ' 天') : ''}
                    ${p.reviewSitePurpose ? kvRow('官网用途（AI 实查）', `<span class="text-gray-200">${escH(p.reviewSitePurpose)}</span>`) : ''}
                `) + detailFoot, '开发者与社交圈');
            const checksSec = sec('命中条件逐项', `
                    ${drawerCard(`
                        ${(p.checks || []).map(c => {
                            const mark = c.unknown ? '?' : (c.ok ? '✓' : '✗');
                            const markCls = c.unknown ? 'text-gray-400' : (c.ok ? 'text-emerald-300' : 'text-rose-300');
                            const txtCls = c.unknown ? 'text-gray-300' : (c.ok ? 'text-gray-400' : 'text-rose-300 font-medium');
                            const valCls = c.unknown ? 'text-gray-400' : (c.ok ? 'text-gray-400' : 'text-rose-300');
                            return `
                            <div class="flex justify-between items-center">
                                <span class="${txtCls}"><span class="font-mono ${markCls} mr-1.5">${mark}</span>${escH(c.n)}${c.unknown ? '<span class="ml-1.5 text-[10px] text-gray-400">未知</span>' : ''}</span>
                                <span class="font-mono ${valCls}">${escH(noYear(c.v))}</span>
                            </div>`;
                        }).join('') || '<div class="text-gray-500">暂无逐项记录。</div>'}
                        ${(p.checks || []).length ? `<div class="pt-1.5 mt-1 border-t border-gray-800 flex justify-between items-center"><span class="text-gray-400">通过 ${(p.checks || []).filter(c => c.ok && !c.unknown).length} / ${(p.checks || []).length}${(p.checks || []).some(c => c.unknown) ? ' <span class="text-gray-400 text-[10px]">（含 ' + (p.checks || []).filter(c => c.unknown).length + ' 道未知）</span>' : ''}</span><span class="font-mono font-bold ${scoreCls(p.reviewScore)}">${p.reviewScore != null ? 'AI ' + p.reviewScore : ''}</span></div>` : ''}
                    `)}
                ` + `
                    ${drawerCard(`
                        ${kvRow('命中关键词', `<span class="flex flex-wrap gap-1">${(p.kw || []).map(k => `<span title="${escH(k)}" class="px-1.5 py-0.5 rounded bg-dark-700 text-gray-300 border border-gray-700 font-mono text-[10px] break-all leading-snug">${escH(k)}</span>`).join('') || '<span class="text-gray-600">—</span>'}</span>`)}
                        ${kvRow('采集来源', escH(p.sources || '—'))}
                        ${mentionDetailTxt(p) ? kvRow('来源出现', escH(mentionDetailTxt(p))) : ''}
                        ${kvRow('抓取时间', shortDT(p.firstSeen))}
                        ${kvRow('关联新玩法', (p.plays && p.plays.length) ? p.plays.map(pl => `<span class="px-2 py-0.5 rounded-full bg-dark-700 text-gray-300 border border-gray-700">${escH(pl)}</span>`).join(' ') : '<span class="text-gray-500">未识别到新机制 / 玩法特征</span>')}
                        ${p.dupCount > 1 ? kvRow('同官网仓库', '共 ' + p.dupCount + ' 个，已合并') : ''}
                    `)}
                `, '未知=查不到，不混成干净通过');
            const whaleSec = p.ca ? whaleSection(p, sec, drawerCard, kvRow) : sec('族谱庄家', drawerCard('<div class="text-gray-400 text-[12px]">' + escH(p.projectCaLabel || '未发币（无CA）') + '：' + escH(p.projectCaStatus === 'pending' ? '官方CA未核清，不认市面同名币，核清后自动查庄家。' : p.projectCaStatus === 'mainnet_no_ca' ? '自有主网币已上线，但没有合约地址；不认市面同名合约，无市场/族谱数据。' : '无官方CA，发币后自动查庄家。') + '</div>'));
            const officialSec = sec('官方直达', `
                    ${drawerPills([
                        p.website ? { href: p.website, icon: 'fa-solid fa-globe', label: '官网' } : null,
                        p.xLink ? { href: p.xLink, icon: 'fa-brands fa-x-twitter', label: 'X 账号' } : null,
                        p.github ? { href: p.github, icon: 'fa-brands fa-github', label: 'GitHub' } : null,
                        gmgnLink(p) ? { href: gmgnLink(p), icon: 'fa-solid fa-chart-line', label: 'GMGN' } : null,
                        p.sourceUrl ? { href: p.sourceUrl, icon: 'fa-solid fa-arrow-up-right-from-square', label: p.sourceLabel || '原文' } : null
                    ])}
                    ${officialMonitorDetailHtml(p)}
                    ${(p.history && p.history.length) ? timelineWrap(p.history.map(h => timelineItem(h.time, h.source, escH(h.event)))) : timelineItem('雷达发现', shortDT(p.firstSeen), `来源：${escH(p.sources || '—')}`, 'bg-indigo-500')}
                `);
            const aiSec = sec('AI 首评 · 复评', `
                    ${drawerCard(`
                        ${axBarsHtml(p)}
                        <div class="er-ai-score-line pt-1.5 mt-1 border-t border-gray-800"><span class="text-gray-400">AI 首评</span><span class="font-mono">${p.reviewScore != null ? `<span class="font-bold ${scoreCls(p.reviewScore)}">首评 ${p.reviewScore}</span>${p.reviewVerdict ? ' · ' + escH(p.reviewVerdict) : ''} · ${escH(projTypeTxt(p))}` : '首评 待评分'}${p.reviewAuthenticity != null ? ` <span class="er-ai-dims">| ${subScore('真实', p.reviewAuthenticity)} · ${subScore('进展', p.reviewCapital)} · ${subScore('新鲜', p.reviewFreshness)}</span>` : ''}</span></div>
                        <div class="pt-1.5 mt-1 border-t border-gray-800 text-gray-200 leading-relaxed">${escH(p.description || p.summary || '—')}</div>
                        <div class="pt-1.5 mt-1 border-t border-gray-800 text-gray-200 leading-relaxed">${staleUnscored(p, isRiskProject(p)) ? escH(STALE_UNSCORED) : structHtml(p.reviewStruct, escH(p.reviewComment || p.aiAnalysis || '—'))}</div>${noveltyDetailHtml(p)}
                        ${p.siteClass ? `<div class="text-[11px] leading-relaxed text-gray-400">官网判定 · ${escH(p.siteClass)}${p.siteVerdictReason ? '：' + escH(p.siteVerdictReason) : ''}</div>` : ''}
                        ${siteQualityLine(p) ? `<div class="text-[11px] leading-relaxed">${siteQualityLine(p)}</div>` : ''}
                        ${memeCraftLine(p) ? `<div class="text-[11px] leading-relaxed">${memeCraftLine(p)}</div>` : ''}
                        ${p.review && p.review.no_review && !String(p.review.result||'').startsWith('存疑') && !String(p.review.result||'').startsWith('坐实') ? `<div class="pt-1.5 mt-1 border-t border-gray-800 text-[11px] text-gray-500">不复盘·${escH(p.review.no_review)}（讨论≥5/新官网/新CA/市值新高回队列）</div>` : p.review && p.review.reviewed ? `<div class="pt-1.5 mt-1 border-t border-gray-800 text-[11px] leading-relaxed text-gray-300"><span class="${reviewToneCls(p.review.result, p.reviewScore)} font-semibold">AI 复评</span> · ${escH(p.review.at || '')}${p.review.count > 1 ? ' · 第' + p.review.count + '次' : ''}：${escH(p.review.result || '')}${p.review.struct ? structHtml(p.review.struct, '') : ''}</div>` : `<div class="pt-1.5 mt-1 border-t border-gray-800 text-[11px] text-gray-500">AI 复评 · ${p.review && p.review.entered ? '待复评（进区 ' + shortDT(p.review.entered) + '）' : '暂无'}</div>`}
                        ${caDiscussLine(p)}
                        ${p.verify ? `<div class="text-[11px] leading-relaxed text-gray-500">待核实：${escH(p.verify)}</div>` : ''}
                    `)}
                `);
            const caCard = `
                <div class="bg-dark-900 p-3.5 rounded-lg border border-gray-800 space-y-2.5">
                    <div class="er-ca-head">
                        <span class="text-xs text-gray-400 font-mono" style="white-space:nowrap">${p.ca ? '合约地址 (CA)' : '发币状态'}</span>
                        <span class="text-xs font-mono text-gray-300 bg-dark-700 px-2 py-0.5 rounded border border-gray-700">${escH(p.chain || '—')}</span>
                    </div>
                    ${p.ca ? `<div class="er-ca-main">
                    <div class="er-ca-addr font-mono text-xs text-white bg-dark-800 px-2 py-1.5 rounded border border-gray-700/50 break-all">
                        <span>${escH(p.ca)}</span>
                        <button onclick="copyText(${jsArg(p.ca)}, 'CA 已复制')" class="text-gray-400 hover:text-white shrink-0" title="复制 CA"><i class="fa-regular fa-copy"></i></button>
                    </div>
                    <div class="er-ca-metrics">
                        ${gmgnLink(p) ? `<a href="${safeHref(gmgnLink(p))}" target="_blank" rel="noopener" class="bg-dark-700 hover:bg-dark-600 text-gray-200 hover:text-white px-2 py-0.5 rounded transition-colors shrink-0" title="在 GMGN 中打开">GMGN <i class="fa-solid fa-arrow-up-right-from-square text-[10px]"></i></a>` : '<span>GMGN：公链未知</span>'}
                        <span>来源<b class="text-gray-200">${escH(p.caSource || '—')}</b></span>
                        ${p.symbol ? `<span>符号<b class="text-white">$${escH(p.symbol)}</b></span>` : ''}
                    </div>
                    </div>` : `<div class="text-[12px] ${p.projectCaStatus === 'pending' ? 'text-rose-300' : 'text-gray-400'}">${escH(p.projectCaLabel || '未发币 · 无 CA')}${p.ghNoToken ? ' · 无发币证据·工具观察' : ''}</div>${p.reviewCryptoIntent ? `<div class="text-[11px] text-gray-400">发币意图：${escH(p.reviewCryptoIntent)}${p.reviewCryptoEvidence ? ' · ' + escH(p.reviewCryptoEvidence) : ''}</div>` : ''}`}
                    <div class="er-ca-risk">${riskMoveButtonHtml()}</div>
                </div>`;
            if (inline) return `
                <div class="er-detail-col er-col-identity"><div class="er-h3">${identitySec}</div><div class="er-h2">${officialSec}</div></div>
                <div class="er-detail-col er-col-checks"><div class="er-h3">${checksSec}</div></div>
                <div class="er-detail-col er-col-whale er-whale-stack"><div class="er-h1">${whaleSec}</div><div class="er-h1 er-ca-card">${caCard}</div></div>
                <div class="er-detail-col er-col-ai"><div class="er-h2">${aiSec}</div></div>
            `;
            return caCard + identitySec + checksSec + '<div class="er-whale-stack">' + whaleSec + officialSec + '</div>' + aiSec;
        }

        function openTokenDetail(id) {
            const t = tokensData.find(item => item.id === id);
            if (!t) { _erEnsureItemShard('token', id).then(ok => { if (ok) openTokenDetail(id); }); return; }
            if (currentKind === 'token' && currentSelectedItem && currentSelectedItem.id === id && !document.getElementById('detailDrawer').classList.contains('translate-x-full')) { closeDrawer(); return; }
            currentSelectedItem = t;
            currentKind = 'token';
            try { localStorage.setItem('er_detail', 'token:' + id); } catch (e) {}
            updateWatchlistBtn();

            document.getElementById('drawerBadge').className = "px-2.5 py-1 text-xs rounded-full font-mono bg-dark-700 text-gray-300 border border-gray-700 shrink-0";
            document.getElementById('drawerBadge').innerText = "CA 资金情报终端";
            document.getElementById('drawerTitle').innerText = symName(t);
            document.getElementById('externalLinkBtn').href = gmgnLink(t) || '#';

            document.getElementById('drawerBody').innerHTML = conclusionLine(t) + marketingBadge(t) + premiumBlockBadge(t) + observeBadge(t) + tokenDetailHtml(t);
            document.getElementById('detailDrawer').classList.remove('translate-x-full');
        }
        function tokenDetailHtml(t, inline) {
            let secNo = 0;
            const sec = (title, inner, note) => drawerSection(String(++secNo).padStart(2, '0'), title, inner, note);
            const riskSigs = (t.riskSignals || []).filter(r => !(t.reviewScore != null && t.reviewScore < 50 && (r === '正常' || r === '风控正常')));
            const caNote = `<span class="er-ca-note">${riskSigs.map(r => `<span class="er-risk-sig"><i class="fa-solid fa-triangle-exclamation text-rose-300"></i>${r}</span>`).join('')}<span>注：本页仅展示，不做计算。首判与评分以云端脚本口径为准。</span></span>`;
            const caCard = `
                <!-- 合约与核心指标 -->
                <div class="bg-dark-900 p-3.5 rounded-lg border border-gray-800 space-y-2.5">
                    <div class="er-ca-head">
                        <span class="text-xs text-gray-400 font-mono" style="white-space:nowrap">合约地址 (CA)</span>
                        <span class="text-xs font-mono text-gray-300 bg-dark-700 px-2 py-0.5 rounded border border-gray-700">${t.chain}</span>
                        ${caNote}
                    </div>
                    <div class="er-ca-main">
                    <div class="er-ca-addr font-mono text-xs text-white bg-dark-800 px-2 py-1.5 rounded border border-gray-700/50 break-all">
                        <span>${t.caFull}</span>
                        <button onclick="copyText(${jsArg(t.caFull)}, 'CA 已复制')" class="text-gray-400 hover:text-white shrink-0" title="复制 CA"><i class="fa-regular fa-copy"></i></button>
                    </div>
                    <div class="er-ca-metrics">
                        ${gmgnLink(t) ? `<a href="${safeHref(gmgnLink(t))}" target="_blank" rel="noopener" class="bg-dark-700 hover:bg-dark-600 text-gray-200 hover:text-white px-2 py-0.5 rounded transition-colors shrink-0" title="在 GMGN 中打开">GMGN <i class="fa-solid fa-arrow-up-right-from-square text-[10px]"></i></a>` : ''}
                        <span>市值<b class="text-white">${t.mcap}</b></span>
                        <span>流动性<b class="text-emerald-300">${t.liquidity}</b></span>
                        <span>24h成交量<b class="text-gray-200">${t.volume24h}</b></span>
                        <span><b class="${depthText(t).cls}">${depthDisplay(t)}</b></span>
                    </div>
                    </div>
                    <div class="er-ca-risk">${riskMoveButtonHtml()}</div>
                </div>`;
            const detailFoot = inline ? `<div class="er-detail-foot"><span class="er-foot-badge">CA 资金情报终端</span><span class="er-foot-name" title="${escH(symName(t))}">${escH(symName(t))}</span><button onclick="event.stopPropagation(); toggleWatch('token',${jsArg(t.id)})" class="bg-dark-700 hover:bg-dark-600 text-gray-200 rounded-md font-medium transition-colors whitespace-nowrap"><i class="fa-${inWatchlist('token', t.id) ? 'solid' : 'regular'} fa-star text-gray-300"></i> ${inWatchlist('token', t.id) ? '已关注' : '加入关注'}</button>${gmgnLink(t) ? `<a href="${safeHref(gmgnLink(t))}" target="_blank" rel="noopener" onclick="event.stopPropagation()" class="bg-indigo-600 hover:bg-indigo-700 text-white rounded-md font-medium transition-colors whitespace-nowrap">原始链接 <i class="fa-solid fa-arrow-up-right-from-square"></i></a>` : ''}<button onclick="event.stopPropagation(); toggleTokenInline(${jsArg(t.id)})" title="收起 (Esc)" class="text-gray-400 hover:text-white rounded-md hover:bg-dark-700 transition-colors whitespace-nowrap">收起 ▴</button></div>` : '';
            const identitySec = sec('身份可信', drawerCard(`
                    ${kvRow('认真分', seriousBadge(t) || '认真待核')}
                    ${t.cred ? kvRow('可信度', t.cred.pending ? '可信待核' : `<span class="font-mono font-bold">${t.cred.score}</span>（开发者 ${t.cred.dev}/50 · 社交圈 ${t.cred.social}/50）`) : kvRow('可信度', '未复盘（沉淀条目不复盘，或官方号/仓库待补齐）')}
                    ${t.cred && t.cred.dev_class ? kvRow('开发者分类', `<span class="text-gray-200">${escH(t.cred.dev_class)}</span>`) : ''}
                    ${t.cred && t.cred.social_class ? kvRow('社交圈分类', `<span class="text-gray-200">${escH(t.cred.social_class)}</span>`) : ''}
                    ${t.cred && t.cred.founder ? kvRow('创始人/账号名', `<span class="text-gray-300">${escH(t.cred.founder)}</span>`) : ''}
                    ${t.cred && t.cred.basis ? kvRow('可信依据', `<span class="text-gray-400 text-[11px]">${escH(t.cred.basis)}</span>`) : ''}
                    ${kvRow('开发者发币数', t.dev === '' || t.dev == null ? '—' : `<span class="${+t.dev >= 3 ? 'text-rose-300' : 'text-emerald-300'}">${t.dev} 个 ${+t.dev >= 3 ? '(惯犯)' : +t.dev === 1 ? '(首发)' : ''}</span>`)}
                    ${kvRow('金主 / 集团', (t.funder && t.funder.includes('集团')) ? `<span class="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/30">${t.funder}</span>` : (t.funder || '—'))}
                    ${kvRow('官网类型', `<span class="${t.siteType === '假官网' ? 'text-rose-300' : 'text-emerald-300'}">${t.siteType || '—'}</span>`)}
                    ${kvRow('被挂/改名/删帖', `${t.xctc === '' || t.xctc == null ? '—' : t.xctc} / ${t.xRename === '' || t.xRename == null ? '—' : t.xRename + ' 次'} / ${t.xDeleted === '' || t.xDeleted == null ? '—' : t.xDeleted}`)}
                    ${kvRow('链（原值）', `${t.chain}${t.chainRaw && t.chainRaw !== t.chain ? ` <span class="text-gray-500">（${t.chainRaw}）</span>` : ''}`)}
                `) + detailFoot);
            const checksSec = sec('命中条件逐项（首判逐项）', `
                    ${drawerCard(`
                        ${(t.checks || []).map(c => {
                            const mark = c.unknown ? '?' : (c.ok ? '✓' : '✗');
                            const markCls = c.unknown ? 'text-gray-400' : (c.ok ? 'text-emerald-300' : 'text-rose-300');
                            const txtCls = c.unknown ? 'text-gray-300' : (c.ok ? 'text-gray-400' : 'text-rose-300 font-medium');
                            const valCls = c.unknown ? 'text-gray-400' : (c.ok ? 'text-gray-400' : 'text-rose-300');
                            return `
                            <div class="flex justify-between items-center">
                                <span class="${txtCls}"><span class="font-mono ${markCls} mr-1.5">${mark}</span>${c.n}${c.unknown ? '<span class="ml-1.5 text-[10px] text-gray-400">未知（放行）</span>' : ''}</span>
                                <span class="font-mono ${valCls}">${noYear(c.v)}</span>
                            </div>`;
                        }).join('')}${(t.checks || []).length === 0 ? (t.verdict ? '<div class="text-gray-500">该 CA 首判结论见下方（逐项记录不全）。</div>' : '<div class="text-gray-500">该 CA 尚未被首判判定（List 首判库暂无此 CA 记录）。</div>') : ''}
                        <div class="pt-1.5 mt-1 border-t border-gray-800 flex justify-between items-center"><span class="text-gray-400">首判 ${firstJudgeTxt(t)}${t.verdictAt ? ' · 判于 ' + shortDT(t.verdictAt) : ''}</span><span class="font-mono font-bold ${t.verdict === 'pass' ? 'text-emerald-300' : t.verdict === 'block' ? 'text-rose-300' : 'text-gray-300'}">${t.verdict === 'pass' ? '首判达标' : t.verdict === 'block' ? '首判未达标 · ' + (t.verdictWhy || '') : ''}</span></div>
                    `)}
                ` + `
                    ${drawerCard(`
                        ${kvRow('持币人数（真实/累计）', `${t.holders || '-'} / ${t.holdersCum || '-'} 人`)}
                        ${kvRow('前 10 大持仓占比', `<span class="text-gray-300 font-bold">${t.top10Holders || '—'}</span>`)}
                        ${kvRow('捆绑买入比例 <span class="text-gray-600">(同块并发买)</span>', t.bundle === '' || t.bundle == null ? '—' : `<span class="${parseFloat(t.bundle) >= 15 ? 'text-rose-300' : ''}">${t.bundle}%</span>`)}
                        ${kvRow('狙击bot占比', t.sniper === '' || t.sniper == null ? '—' : `<span class="${parseFloat(t.sniper) >= 15 ? 'text-rose-300' : ''}">${t.sniper}%</span>`)}
                        ${kvRow('聪明钱 / KOL / 机器人', `${t.smt || '—'} / ${t.kol || '—'} / ${t.bot || '—'}`)}
                        ${kvRow('开发者发币数', t.dev === '' || t.dev == null ? '—' : `<span class="${+t.dev >= 3 ? 'text-rose-300' : 'text-emerald-300'}">${t.dev} 个 ${+t.dev >= 3 ? '(惯犯)' : +t.dev === 1 ? '(首发)' : ''}</span>`)}
                        ${kvRow('金主 / 集团', (t.funder && t.funder.includes('集团')) ? `<span class="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/30">${t.funder}</span>` : (t.funder || '—'))}
                        ${kvRow('疑似关联钱包行为', `<span class="text-rose-300">${t.suspectedWhales}</span>`)}
                        ${mentionDetailTxt(t) ? kvRow('来源出现', escH(mentionDetailTxt(t))) : ''}
                    `)}
                ${(t.largeBuy24h !== '—' || t.largeSell24h !== '—') ? drawerCard(`
                    <div class="grid grid-cols-2 gap-3">
                        <div class="bg-dark-900 p-3.5 rounded-lg border border-gray-800">
                            <div class="text-xs text-gray-400">大额买入 (24h)</div>
                            <div class="text-base font-mono font-bold text-gray-500 mt-1">${t.largeBuy24h}</div>
                        </div>
                        <div class="bg-dark-900 p-3.5 rounded-lg border border-gray-800">
                            <div class="text-xs text-gray-400">大额卖出 (24h)</div>
                            <div class="text-base font-mono font-bold text-gray-500 mt-1">${t.largeSell24h}</div>
                        </div>
                    </div>
                `) : ''}

                ${t.largeTransactions && t.largeTransactions.length ? drawerCard(`
                    <div class="bg-dark-900 rounded-lg border border-gray-800 overflow-hidden overflow-x-auto text-xs">
                        <table class="w-full text-left">
                            <thead class="bg-dark-800 text-gray-400 font-mono">
                                <tr><th class="p-2.5">时间</th><th class="p-2.5">标签</th><th class="p-2.5">行为</th><th class="p-2.5 text-right">金额</th></tr>
                            </thead>
                            <tbody class="divide-y divide-gray-800 font-mono">
                                ${t.largeTransactions.map(tx => `
                                    <tr>
                                        <td class="p-2.5 text-gray-400">${shortDT(tx.time)}</td>
                                        <td class="p-2.5 text-gray-200">${tx.tag}</td>
                                        <td class="p-2.5 ${tx.type === '大额买入' ? 'text-emerald-300' : 'text-rose-300'}">${tx.type}</td>
                                        <td class="p-2.5 text-right text-white">${tx.amount}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                `) : ''}


                `, '阈值见云端脚本 · 未知=查不到按口径放行');
            const whaleSec = whaleSection(t, sec, drawerCard, kvRow);
            const officialSec = sec('官方直达', `
                    ${drawerPills([
                        t.web ? { href: t.web, icon: 'fa-solid fa-globe', label: '官网' } : null,
                        t.x ? { href: t.x, icon: 'fa-brands fa-x-twitter', label: 'X 账号' } : null,
                        t.tg ? { href: t.tg, icon: 'fa-brands fa-telegram', label: 'Telegram' } : null,
                        gmgnLink(t) ? { href: gmgnLink(t), icon: 'fa-solid fa-chart-line', label: 'GMGN' } : null,
                        t.sourceUrl ? { href: t.sourceUrl, icon: 'fa-solid fa-arrow-up-right-from-square', label: '原文' } : null
                    ])}
                    ${timelineItem('T0 上线', shortDT(t.openAt), `发射平台 ${t.lp || '-'} · 池龄 ${t.ageH === '' || t.ageH == null ? '未知' : (parseFloat(t.ageH) <= 72 ? '<span class="text-emerald-300">≤72h</span>' : '<span class="text-rose-300">>72h</span>')}`, 'bg-gray-500')}
                    ${timelineItem('T1 雷达发现', shortDT(t.discoveredTime), `来源：${t.src}${t.subSource ? ' · ' + t.subSource : ''} · 当时市值 ${t.mcapAtFind}`, 'bg-indigo-500')}
                    ${timelineItem('现在', '', `市值 ${t.mcap} · 较发现时 <span class="font-mono ${parseFloat(t.chgSinceFind) >= 0 ? 'text-emerald-300' : 'text-rose-300'}">${t.chgSinceFind}%</span>（${t.mcapAtFind} → ${t.mcap}）`, 'bg-emerald-500')}
                `);
            const aiSec = sec('AI 首评 · 复评', `
                    ${drawerCard(`
                        ${axBarsHtml(t)}
                        <div class="er-ai-score-line pt-1.5 mt-1 border-t border-gray-800"><span class="text-gray-400">AI 首评</span><span class="font-mono">${t.reviewScore != null ? `<span class="font-bold ${scoreCls(t.reviewScore)}">首评 ${t.reviewScore}</span>${t.reviewVerdict ? ' · ' + escH(t.reviewVerdict) : ''}${t.reviewCategory ? ' · ' + escH(t.reviewCategory) : ''}` : '首评 待评分'}${t.reviewAuthenticity != null ? ` <span class="er-ai-dims">| ${subScore('真实', t.reviewAuthenticity)} · ${subScore('资金', t.reviewCapital)} · ${subScore('新鲜', t.reviewFreshness)}</span>` : ''}</span></div>
                        <div class="pt-1.5 mt-1 border-t border-gray-800 text-gray-200 leading-relaxed">${staleUnscored(t, isRiskToken(t)) ? escH(STALE_UNSCORED) : structHtml(t.reviewStruct, escH(t.reviewComment || t.aiAnalysis || '—'))}</div>${noveltyDetailHtml(t)}
                        ${siteQualityLine(t) ? `<div class="text-[11px] leading-relaxed">${siteQualityLine(t)}</div>` : ''}
                        ${memeCraftLine(t) ? `<div class="text-[11px] leading-relaxed">${memeCraftLine(t)}</div>` : ''}
                        ${t.review && t.review.no_review && !String(t.review.result||'').startsWith('存疑') && !String(t.review.result||'').startsWith('坐实') ? `<div class="pt-1.5 mt-1 border-t border-gray-800 text-[11px] text-gray-500">不复盘·${escH(t.review.no_review)}（讨论≥5/新官网/新CA/市值新高回队列）</div>` : t.review && t.review.reviewed ? `<div class="pt-1.5 mt-1 border-t border-gray-800 text-[11px] leading-relaxed text-gray-300"><span class="${reviewToneCls(t.review.result, t.reviewScore)} font-semibold">AI 复评</span> · ${escH(t.review.at || '')}${t.review.count > 1 ? ' · 第' + t.review.count + '次' : ''}：${escH(t.review.result || '')}${t.review.struct ? structHtml(t.review.struct, '') : ''}</div>` : `<div class="pt-1.5 mt-1 border-t border-gray-800 text-[11px] text-gray-500">AI 复评 · ${t.review && t.review.entered ? '待复评（进区 ' + shortDT(t.review.entered) + '）' : '暂无'}</div>`}
                        ${caDiscussLine(t)}
                    `)}
                `);
            if (inline) return `
                <div class="er-detail-col er-col-identity"><div class="er-h3">${identitySec}</div><div class="er-h2">${officialSec}</div></div>
                <div class="er-detail-col er-col-checks"><div class="er-h3">${checksSec}</div></div>
                <div class="er-detail-col er-col-whale er-whale-stack"><div class="er-h1">${whaleSec}</div><div class="er-h1 er-ca-card">${caCard}</div></div>
                <div class="er-detail-col er-col-ai"><div class="er-h2">${aiSec}</div></div>
            `;
            return caCard + identitySec + checksSec + '<div class="er-whale-stack">' + whaleSec + officialSec + '</div>' + aiSec;
        }

        function closeDrawer() {
            document.getElementById('detailDrawer').classList.add('translate-x-full');
            try { localStorage.removeItem('er_detail'); } catch (e) {}
            currentSelectedItem = null;
            currentKind = null;
        }

        document.addEventListener('keydown', e => {
            if (e.key === 'Escape' && !document.getElementById('detailDrawer').classList.contains('translate-x-full')) closeDrawer();
            else if (e.key === 'Escape' && expandedTokenId) toggleTokenInline(expandedTokenId);
            else if (e.key === 'Escape' && expandedProjectId) toggleProjectInline(expandedProjectId);
        });

        document.addEventListener('click', e => {
            const dr = document.getElementById('detailDrawer');
            if (!dr || dr.classList.contains('translate-x-full')) return;
            if (e.target.closest('#detailDrawer')) return;
            const opener = e.target.closest('[onclick]');
            if (opener && /open(Token|Project)Detail/.test(opener.getAttribute('onclick') || '')) return;
            closeDrawer();
        });

        function updateWatchlistBtn() {
            if (!currentSelectedItem || !currentKind) return;
            const on = inWatchlist(currentKind, currentSelectedItem.id);
            document.getElementById('watchlistIcon').className = on ? 'fa-solid fa-star text-gray-300' : 'fa-regular fa-star text-gray-300';
            document.getElementById('watchlistText').innerText = on ? '已关注（点击取消）' : '加入关注';
        }
        function toggleWatch(kind, id) {
            const idx = watchlist.findIndex(w => w.key === wlKey(kind, id));
            if (idx >= 0) {
                watchlist.splice(idx, 1);
                toast('已取消关注');
            } else {
                watchlist.push({ key: wlKey(kind, id), addedAt: mmdd_hhmm(new Date()) });
                toast('<i class="fa-solid fa-star text-gray-300 mr-1"></i>已加入关注，刷新不丢');
            }
            saveJSON('er_watchlist', watchlist);
            updateWatchlistBtn();
            renderContent();
        }
        function toggleWatchlistCurrent() {
            if (!currentSelectedItem || !currentKind) return;
            toggleWatch(currentKind, currentSelectedItem.id);
        }

        let searchDebounceTimer = null;
        function handleSearch() {
            const inp = document.getElementById('searchInput');
            const clr = document.getElementById('searchClear');
            if (clr && inp) clr.classList.toggle('on', !!inp.value);
            clearTimeout(searchDebounceTimer); searchDebounceTimer = setTimeout(applySearch, 200);
        }
        function clearSearch() {
            const inp = document.getElementById('searchInput');
            if (inp) { inp.value = ''; inp.focus(); }
            const clr = document.getElementById('searchClear');
            if (clr) clr.classList.remove('on');
            applySearch();
        }
        function applySearch() {
            filters.q = document.getElementById('searchInput').value.trim();
            resetPageState();
            if (filters.q) _erEnsureSearchShard();
            if (filters.q && currentTab !== 'search' && currentTab !== 'rules' && currentTab !== 'alllib' && currentTab !== 'gmgnws') { window._preSearchTab = currentTab; switchTab('search'); }
            else if (!filters.q && currentTab === 'search' && window._preSearchTab) switchTab(window._preSearchTab);
            else renderContent();
            updateNavBadges();
        }
        function sectionOf(e) {
            if (e.pageLabel) return e.pageLabel;
            const _lib = (z, st, kind) => z === 'risk' ? '高风险' : z === 'old' ? '老项目' : z === 'meme' ? (st === '精选' ? '精选 · MEME库' : 'MEME库') : z === 'early' ? (st === '精选' ? (kind === 'token' ? '精选 · 早期CA库' : '精选 · 早期项目库') : (kind === 'token' ? '早期CA库' : '早期项目库')) : '待核';
            if (e.kind === 'token') {
                const t = tokensData.find(x => x.id === e.id);
                if (!t) return _lib(e.zone, e.state, 'token'); /* lite 索引兜底：lite 契约其他路 */
                return _lib(tokenZone(t), decideState(t), 'token');
            }
            const pr = projectsData.find(x => x.id === e.id);
            if (!pr) return _lib(e.zone, e.state, 'project');
            return _lib(projectZone(pr), decideState(pr), 'project');
        }
        function sectionReasonHtml(e) {
            if (e.pageLabel) return '';
            let reasons = [];
            const x = e.kind === 'token' ? tokensData.find(t => t.id === e.id) : projectsData.find(p => p.id === e.id);
            if (!x) return '';
            const z = e.kind === 'token' ? tokenZone(x) : projectZone(x);
            const d = decideOf(x);
            if (z === 'risk') { reasons = e.kind === 'token' ? riskReasons(x) : projectRiskReasons(x); if (!reasons.length) reasons.push('高风险'); }
            else if (z === 'old') reasons = [(d && d.oldLabel) || '老项目'];
            else if (z === 'pending') reasons = ['判定待核'];
            if (!reasons.length) return '';
            return `<div class="mt-1 flex flex-wrap gap-1">${reasons.map(r => `<span class="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-300 border border-rose-500/30 text-[10px]">${escH(r)}</span>`).join('')}</div>`;
        }
        function handleFilter() {
            resetPageState();
            renderContent();
            updateNavBadges();
        }
        function updateNavBadges() {
            const _lc = _erLite().length ? _erLiteCounts() : null;
            const _liteWait = !_erLiteReady(); // lite分片未到：全量类徽章显…不拿早期子集冒充
            const _mc = (_erMeta() && _erMeta().counts) || {};
            const set = function (id, v) { const el = document.getElementById(id); if (el) el.textContent = v; };
            const _tb = n => n == null ? '…' : '今 ' + n;
            set('navBadgeProjects', _tb(_lc ? _lc.todayEarlyP : null));
            set('navBadgeTokens', _tb(_lc ? (_lc.todayEarlyT + _lc.todayMeme) : null));
            set('navBadgeRisk', _tb(_lc ? _lc.todayRisk : null));
            set('navBadgeOld', _tb(_lc ? _lc.todayOld : null));
            set('navBadgeRaw', _tb(_lc ? _lc.todayPremium : null));
            set('navBadgeMobai', _tb(_mc.mobaiTodayWebsite != null ? _mc.mobaiTodayWebsite : null)); // counts未到显…不显0冒充(今N统一口径2026-12-25)
            set('navBadgeAlllib', _tb(_lc ? _lc.todayAlllib : null));
            set('navBadgeChain', _tb(_mc.chainToday != null ? _mc.chainToday : null));
            set('navBadgeXkit', _tb(_mc.xkitToday != null ? _mc.xkitToday : null));
            set('navBadgeGrok', _tb(_mc.grokToday != null ? _mc.grokToday : null));
            const _gb = document.getElementById('navBadgeGrok');
            if (_gb) _gb.title = '今日新进 Grok ' + (_mc.grokToday != null ? _mc.grokToday : '…') + ' 条' + (_mc.grokTodayDate ? '（' + _mc.grokTodayDate + '）' : '') + '，今日名单含再出现条目在页内；早期 ' + (_lc ? _lc.grokEarly : 0) + ' 条在页内';
            ['Raw', 'Projects', 'Tokens', 'Meme', 'Risk', 'Old', 'Alllib', 'Xkit', 'Mobai', 'Grok', 'Chain'].forEach(function (k) {
                const _s = document.getElementById('navBadge' + k), _d = document.getElementById('mBadge' + k);
                if (_s && _d) _d.textContent = _s.textContent;
            });
            updateSysStatus();
            const pc = document.getElementById('pendingCounts');
            if (pc) pc.textContent = pendingTxt() + ((typeof opsData !== 'undefined' && opsData && opsData.generated_at) ? ' · 数据 ' + opsData.generated_at : '');
            updateSeenDots();
        }

        function updateSysStatus() {
            const dot = document.getElementById('sysDot'), txt = document.getElementById('sysTxt'), wrap = document.getElementById('sysStatus');
            if (!dot || !txt) return;
            const ga = (typeof opsData !== 'undefined' && opsData && opsData.generated_at) ? String(opsData.generated_at) : '';
            const m = /(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(ga);
            if (!m) { dot.className = 'w-2 h-2 rounded-full bg-gray-500 mr-1.5'; txt.textContent = '数据时间未知'; if (wrap) wrap.className = 'flex items-center text-gray-400'; return; }
            const now = new Date(); let best = null;
            [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].forEach(y => { const d = new Date(y, +m[1] - 1, +m[2], +m[3], +m[4]); if (d <= new Date(now.getTime() + 5 * 60000) && (!best || d > best)) best = d; });
            const ageMin = best ? Math.max(0, Math.round((now - best) / 60000)) : 9999;
            const _cap = document.getElementById('erNewCapsule');
            if (_cap && _cap.classList.contains('on')) { dot.className = 'w-2 h-2 rounded-full bg-gray-400 animate-pulse mr-1.5'; txt.textContent = '有新数据待应用（点顶部胶囊）'; if (wrap) wrap.className = 'flex items-center text-gray-300'; return; }
            if (ageMin <= 20) { dot.className = 'w-2 h-2 rounded-full bg-emerald-500 animate-pulse mr-1.5'; txt.textContent = '实时运行中'; if (wrap) wrap.className = 'flex items-center text-emerald-300'; }
            else { dot.className = 'w-2 h-2 rounded-full bg-rose-500 animate-pulse mr-1.5'; txt.textContent = '数据已停滞 ' + ageMin + ' 分钟'; if (wrap) wrap.className = 'flex items-center text-rose-300 font-semibold'; }
        }
        setInterval(updateSysStatus, 60000);
        function refreshData() {
            const btn = document.getElementById('refreshBtn');
            btn.disabled = true;
            btn.querySelector('i').classList.add('fa-spin');
            _erSaveViewState();
            setTimeout(() => location.reload(), 350);
        }
        let _erLastInteract = Date.now();
        ['scroll', 'click', 'keydown', 'touchstart', 'wheel'].forEach(function (ev) {
            document.addEventListener(ev, function () { _erLastInteract = Date.now(); }, { passive: true, capture: true });
        });
        function _erDetailOpen() {
            const dr = document.getElementById('detailDrawer');
            if (dr && !dr.classList.contains('translate-x-full')) return true;
            const sheet = document.getElementById('mMoreSheet');
            if (sheet && sheet.classList.contains('open')) return true;
            const ae = document.activeElement;
            if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName || '')) return true;
            return false;
        }
        function _erReading() {
            if (_erDetailOpen()) return true;
            if (expandedTokenId || expandedProjectId) return true;
            const sc = document.getElementById('mainContentArea');
            if (sc && sc.scrollTop > 200) return true;
            if ((window.scrollY || 0) > 200) return true;
            return false;
        }
        function erApplyPending() {
            const pend = _erPoll.pendingData;
            const cap = document.getElementById('erNewCapsule');
            if (cap) cap.classList.remove('on');
            if (!pend) { _erSchedulePoll(0); return; }
            Object.keys(pend.win).forEach(function (k) { window[k] = pend.win[k]; });
            _erPoll.pendingData = null;
            _erPoll.pending = null;
            _erApplyNewData(pend.ver);
            _erPoll.pagesigs = pend.ver.pagesigs || _erPoll.pagesigs;
            _erSchedulePoll(75000);
        }
        function _erSaveViewState() {
            try {
                const sc = document.getElementById('mainContentArea');
                const openFolds = Array.from(document.querySelectorAll('details[id][open]')).map(function (d) { return d.id; });
                sessionStorage.setItem('er_autorefresh', JSON.stringify({
                    y: sc ? sc.scrollTop : 0, wy: window.scrollY || 0,
                    tab: currentTab, hash: location.hash, folds: openFolds, at: Date.now()
                }));
            } catch (e) {}
        }
        function _erRestoreAutoRefresh() {
            let st = null;
            try {
                st = JSON.parse(sessionStorage.getItem('er_autorefresh') || 'null');
                sessionStorage.removeItem('er_autorefresh');
            } catch (e) {}
            if (!st || Date.now() - (st.at || 0) > 10 * 60 * 1000) return;
            if (st.hash && location.hash !== st.hash) { try { history.replaceState(null, '', st.hash); } catch (e) {} }
            if (st.tab === 'official') st.tab = 'projects'; // 官方号已并入早期项目库
            if (st.tab && st.tab !== currentTab && ['home', 'projects', 'tokens', 'meme', 'raw', 'watchlist', 'sources', 'rules', 'ai', 'risk', 'old', 'alllib', 'mobai', 'grok', 'chaindeploy', 'xkitlib', 'gmgnws', 'eqn', 'vanity', 'news', 'track', 'status'].indexOf(st.tab) >= 0) switchTab(st.tab);
            (st.folds || []).forEach(function (id) { const d = document.getElementById(id); if (d) d.open = true; });
            const applyScroll = function () {
                const sc = document.getElementById('mainContentArea');
                if (sc && typeof st.y === 'number') sc.scrollTop = st.y;
                if (typeof st.wy === 'number' && st.wy > 0) window.scrollTo(0, st.wy);
            };
            requestAnimationFrame(function () { requestAnimationFrame(applyScroll); });
            setTimeout(applyScroll, 300);
        }
        const _erPoll = { timer: null, fail: 0, busy: false, pending: null, current: null, sig: null, pagesigs: null, started: false };
        function _erUpdateDecision(ver, cur) {
            if (!ver || !/^board_data(\.[a-f0-9]+)?\.js$/.test(ver.data || '')) return 'same';
            if (ver.sig && cur.sig) { if (ver.sig === cur.sig) return 'same'; }
            else if (ver.data === cur.current) return 'same';
            if (cur.force) return 'apply'; // 点开库直接取最新，不等空闲避让
            const ps = ver.pagesigs || null, cs = cur.pagesigs || null;
            if (ps && cs && ps[cur.tab] && cs[cur.tab] && ps[cur.tab] === cs[cur.tab]) return 'silent';
            const _idleMs = Date.now() - (cur.lastInteract || 0);
            if (cur.tab === 'sources' && _idleMs < 60000) return 'delay';
            if (cur.reading && _idleMs < 300000) return 'delay'; // 阅读避让上限5分钟无操作强制应用(2026-12-23:滚动停留致数据停滞52分钟误报)
            if (_idleMs < 15000) return 'delay-idle';
            return 'apply';
        }
        function _erCurrentDataFile() {
            const s = document.querySelector('script[src*="board_data"]');
            const m = s && /board_data(\.[a-f0-9]+)?\.js/.exec(s.getAttribute('src') || '');
            return m ? m[0] : null;
        }
        function _erSchedulePoll(ms) {
            clearTimeout(_erPoll.timer);
            _erPoll.timer = setTimeout(_erCheckUpdate, ms);
        }
        function _erApplyNewData(ver, silent) {
            const sc = document.getElementById('mainContentArea');
            const y = sc ? sc.scrollTop : 0, wy = window.scrollY || 0;
            let _anchor = null;
            const _scRect = sc ? sc.getBoundingClientRect() : { top: 0 };
            document.querySelectorAll('#tabContent [data-er-anchor]').forEach(function (el) {
                if (_anchor) return;
                const r = el.getBoundingClientRect();
                if (r.bottom > _scRect.top + 8) _anchor = { id: el.getAttribute('data-er-anchor'), top: r.top };
            });
            const openFolds = Array.from(document.querySelectorAll('details[id][open]')).map(function (d) { return d.id; });
            const hScrolls = Array.from(document.querySelectorAll('#tabContent .overflow-x-auto')).map(function (d) { return d.scrollLeft; });
            tokensData = window.tokensData || [];
            projectsData = window.projectsData || [];
            const _searchWasLoaded = !!_erShardState.loaded.search;
            _erShardState.loaded = {}; _erShardState.loading = {};
            window.__erLitePack = null; // lite 随新数据换版，旧索引不冒充新版
            _erEnsureLite();
            if (_searchWasLoaded) _erEnsureSearchShard(); // 搜索索引随新数据换版，防新条目搜不到
            if (!silent) { mobaiData = []; grokData = null; xkitLibrary = null; xkitAllPosts = null; window.xkitAllPosts = null; window.opsHtml = ''; }
            chainDeployData = window.chainDeployData || null;
            opsData = window.opsData || null;
            unifiedKeywords = (window.sourcesLive && window.sourcesLive.keywords) || unifiedKeywords;
            unifiedKeywordsMid = (window.sourcesLive && window.sourcesLive.keywordsMid) || unifiedKeywordsMid;
            _siteGroups = null;
            applyManualRisk();
            applyManualKeep();
            if (currentSelectedItem && currentKind) {
                const pool = currentKind === 'token' ? tokensData : projectsData;
                const fresh = pool.find(function (x) { return x.id === currentSelectedItem.id; });
                if (fresh) currentSelectedItem = fresh;
            }
            const banner = document.getElementById('boardDataBanner');
            if (banner) banner.classList.add('hidden');
            if (!silent) { if (_erNeedsShards(currentTab).length) { _erEnsureTabShards(currentTab); } else { renderContent(); } }
            updateNavBadges();
            openFolds.forEach(function (id) { const d = document.getElementById(id); if (d) d.open = true; });
            Array.from(document.querySelectorAll('#tabContent .overflow-x-auto')).forEach(function (d, i) { if (hScrolls[i]) d.scrollLeft = hScrolls[i]; });
            const restoreScroll = function () {
                if (_anchor) {
                    const el = document.querySelector('#tabContent [data-er-anchor="' + _anchor.id.replace(/"/g, '') + '"]');
                    if (el) {
                        const delta = el.getBoundingClientRect().top - _anchor.top;
                        if (sc && sc.scrollTop > 0) { sc.scrollTop += delta; return; }
                        if (wy > 0) { window.scrollTo(0, wy + delta); return; }
                    }
                }
                if (sc) sc.scrollTop = y; if (wy > 0) window.scrollTo(0, wy);
            };
            requestAnimationFrame(function () { requestAnimationFrame(restoreScroll); });
            setTimeout(restoreScroll, 200);
            _erPoll.current = ver.data;
            _erPoll.sig = ver.sig || (window.boardMeta && window.boardMeta.sig) || _erPoll.sig;
            _erPoll.pagesigs = ver.pagesigs || (window.boardMeta && window.boardMeta.pagesigs) || _erPoll.pagesigs;
            lastSync = new Date();
            const stamp = document.getElementById('boardStamp');
            if (stamp && ver.stamp && silent) stamp.textContent = ver.stamp;
            if (stamp && ver.stamp && !silent) {
                stamp.textContent = ver.stamp;
                stamp.classList.remove('text-gray-400');
                stamp.classList.add('text-emerald-300');
                setTimeout(function () { stamp.classList.remove('text-emerald-300'); stamp.classList.add('text-gray-400'); }, 4000);
            }
        }
        function _erLoadDataFile(ver) {
            return new Promise(function (resolve, reject) {
                const s = document.createElement('script');
                s.src = /^board_data\.js$/.test(ver.data) && ver.sig ? ver.data + '?v=' + ver.sig : ver.data;
                s.onload = function () {
                    s.remove();
                    if (Array.isArray(window.tokensData) && Array.isArray(window.projectsData)) resolve();
                    else reject(new Error('board_data shape'));
                };
                s.onerror = function () { s.remove(); reject(new Error('board_data load')); };
                document.head.appendChild(s);
            });
        }
        function _erCheckUpdate(force) {
            if (!_erPoll.current) return;               // 内联数据模式无board_data，不轮询
            if (document.hidden && !force) { _erSchedulePoll(75000); return; }
            if (_erPoll.busy) { if (!force) _erSchedulePoll(10000); return; }
            _erPoll.busy = true;
            fetch('version.json?t=' + Date.now(), { cache: 'no-store' })
                .then(function (r) { if (!r.ok) throw new Error('version ' + r.status); return r.json(); })
                .then(function (ver) {
                    _erPoll.fail = 0;
                    const _dec = _erUpdateDecision(ver, { current: _erPoll.current, sig: _erPoll.sig, force: !!force,
                        pagesigs: _erPoll.pagesigs, tab: currentTab, reading: _erReading(), lastInteract: _erLastInteract });
                    if (_dec === 'same') {
                        _erPoll.pending = null;
                        const _st0 = document.getElementById('boardStamp');
                        if (_st0 && ver.stamp) _st0.textContent = ver.stamp;
                        _erSchedulePoll(75000); return null;
                    }
                    if (_dec === 'silent') {
                        if (ver.sig && _erPoll.sig && ver.sig === _erPoll.sig) {
                            _erPoll.current = ver.data; _erPoll.pagesigs = ver.pagesigs || _erPoll.pagesigs;
                            _erPoll.pending = null;
                            const _st = document.getElementById('boardStamp');
                            if (_st && ver.stamp) _st.textContent = ver.stamp;
                            _erSchedulePoll(75000); return null;
                        }
                        return _erLoadDataFile(ver).then(function () {
                            _erPoll.pending = null; _erPoll.pendingData = null;
                            _erApplyNewData(ver, true);
                            _erSchedulePoll(75000);
                        });
                    }
                    if (_dec === 'delay-idle') {
                        _erSchedulePoll(15000); return null;
                    }
                    if (_dec === 'delay') {
                        if (_erPoll.pending && _erPoll.pending.sig && _erPoll.pending.sig === ver.sig) { _erSchedulePoll(15000); return null; }
                        const _oldLiteN = (_erMeta() && _erMeta().liteN != null) ? _erMeta().liteN : _erLite().length;
                        const _winKeys = ['tokensData', 'projectsData', 'chainDeployData', 'opsData', 'publicData', 'boardMeta', 'sourcesLive'];
                        const _oldWin = {}; _winKeys.forEach(k => { _oldWin[k] = window[k]; });
                        return _erLoadDataFile(ver).then(function () {
                            const _newWin = {}; _winKeys.forEach(k => { _newWin[k] = window[k]; });
                            const _newLiteN = (window.boardMeta && window.boardMeta.liteN != null) ? window.boardMeta.liteN : null;
                            const _newN = _newLiteN != null ? Math.max(0, _newLiteN - _oldLiteN) : 0;
                            _winKeys.forEach(k => { window[k] = _oldWin[k]; });
                            _erPoll.pending = ver;
                            _erPoll.pendingData = { ver: ver, win: _newWin };
                            const cap = document.getElementById('erNewCapsule');
                            if (cap) {
                                cap.textContent = _newN > 0 ? ('有 ' + _newN + ' 条新进，点看') : '有新数据，点看';
                                cap.classList.add('on');
                            }
                            _erSchedulePoll(15000);
                        });
                    }
                    return _erLoadDataFile(ver).then(function () {
                        _erPoll.pending = null;
                        _erPoll.pendingData = null;
                        const cap = document.getElementById('erNewCapsule');
                        if (cap) cap.classList.remove('on');
                        _erApplyNewData(ver);
                        _erSchedulePoll(75000);
                    });
                })
                .catch(function () {
                    _erPoll.fail += 1;
                    _erSchedulePoll(Math.min(75000 * Math.pow(2, _erPoll.fail), 300000));
                })
                .then(function () { _erPoll.busy = false; });
        }
        function _erStartAutoUpdate() {
            if (_erPoll.started) return;
            _erPoll.started = true;
            _erPoll.current = _erCurrentDataFile();
            _erPoll.sig = (window.boardMeta && window.boardMeta.sig) || null;
            _erPoll.pagesigs = (window.boardMeta && window.boardMeta.pagesigs) || null;
            if (!_erPoll.current) return;
            document.addEventListener('visibilitychange', function () {
                if (!document.hidden) _erSchedulePoll(0);
            });
            _erSchedulePoll(0); // 打开即查 version，缓存旧数据 sig 对不上立刻换最新；之后75秒轮询
        }
        window.__erAutoUpdate = { check: _erCheckUpdate, poll: _erPoll, decide: _erUpdateDecision };
        function recalcScores() { renderContent(); }

        let SCOPE = loadJSON('er_scope', 'both');
        function setScope(v) { SCOPE = v; saveJSON('er_scope', v); renderContent(); toast('监控范围已切换：' + ({ both: '项目 + 新玩法', projects: '只做早期项目', tag: '玩法作项目标签' }[v])); }

        window.onload = function() {
            lastSync = new Date();
            _erStartAutoUpdate();
            if (!window.__boardDataOk || !window.__boardDataOk()) { window.__boardDataFailed && window.__boardDataFailed(); updateSysStatus(); return; }
            _erEnsureLite(); // lite 独立分片打开页面即异步加载，徽章/全量库/搜索靠它
            updateNavBadges();
            _erLibInit(); // 两库徽章+60秒刷新（大所/靓号）
            let savedTab = 'home', savedDetail = '';
            try {
                savedTab = localStorage.getItem('er_tab') || 'home'; if (savedTab === 'search') savedTab = 'home';
                if (savedTab === 'official') savedTab = 'projects'; // 官方号已并入早期项目库，旧存档转早期库
                savedDetail = localStorage.getItem('er_detail') || '';
            } catch (e) {}
            if (['projects', 'tokens', 'meme', 'raw', 'watchlist', 'sources', 'rules', 'ai', 'risk', 'old', 'alllib', 'mobai', 'grok', 'chaindeploy', 'xkitlib', 'gmgnws', 'eqn', 'vanity', 'news', 'track', 'status'].indexOf(savedTab) >= 0 && savedTab !== 'home') {
                switchTab(savedTab);
            } else {
                renderContent();
            }
            if (savedDetail) {
                const parts = savedDetail.split(':');
                const did = parts.slice(1).join(':');
                if (parts[0] === 'token' && savedTab === 'tokens') { expandedTokenId = did; const _t = tokensData.find(x => x.id === did); if (_t) { currentSelectedItem = _t; currentKind = 'token'; } renderContent(); }
                else if (parts[0] === 'token') openTokenDetail(did);
                else if (parts[0] === 'project' && savedTab === 'projects') { expandedProjectId = did; const _p = projectsData.find(x => x.id === did); if (_p) { currentSelectedItem = _p; currentKind = 'project'; } renderContent(); }
                else if (parts[0] === 'project') openProjectDetail(did);
            }
            _erRestoreAutoRefresh();
        };
    