#!/usr/bin/env node
/*
 * SPACERZ MINT BOT  (Robinhood Chain, SeaDrop)
 * Dijalankan sendiri di HP (Termux). Tidak butuh bot / langganan apa pun.
 * Private key HANYA dibaca dari file .env di HP kamu. Jangan pernah kirim ke siapa pun.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { ethers } = require('ethers');

// ---------- .env ----------
function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf('=');
    if (i < 0) continue;
    const k = line.slice(0, i).trim();
    let v = line.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[k] === undefined || process.env[k] === '') process.env[k] = v;
  }
}
loadEnv(path.join(__dirname, '.env'));
const E = (k, d = '') => (process.env[k] !== undefined && process.env[k] !== '' ? process.env[k] : d);
const N = (k, d) => { const v = Number(E(k, String(d))); return Number.isFinite(v) ? v : d; };
const ON = (k, d) => ['1', 'true', 'yes', 'ya', 'on'].includes(E(k, d ? '1' : '0').toLowerCase());

const CFG = {
  chainId: N('CHAIN_ID', 4663),
  rpcs: [E('RPC_URL', 'https://rpc.mainnet.chain.robinhood.com'), ...E('RPC_URL_BACKUP', '').split(',').map((s) => s.trim()).filter(Boolean)],
  contract: ethers.getAddress(E('CONTRACT', '0xfa4ba3b58d937a68da3abf98a1dbaaef2da090d0').toLowerCase()),
  seadrop: ethers.getAddress(E('SEADROP', '0x00005EA00Ac477B1030CE78506496e8C2dE24bf5').toLowerCase()),
  quantity: BigInt(N('QUANTITY', 1)),
  stage: E('STAGE', 'auto').toLowerCase(),            // auto | public | allowlist | opensea
  dry: ON('DRY_RUN', true),
  startAt: E('START_AT', ''),                          // contoh: 2026-12-02T14:00:00Z
  pollMs: N('POLL_MS', 250),
  idlePollMs: N('IDLE_POLL_MS', 2000),
  tipGwei: E('PRIORITY_GWEI', '0.1'),                  // "gas bump" (priority fee)
  feeBumpPct: N('FEE_BUMP_PERCENT', 50),               // maxFee = baseFee * (1+bump)
  gasBumpPct: N('GAS_BUMP_PERCENT', 30),               // gas limit = estimasi * (1+bump)
  gasLimit: E('GAS_LIMIT', ''),
  maxAttempts: N('MAX_ATTEMPTS', 40),
  maxPriceEth: E('MAX_PRICE_ETH', '0.01'),             // batas aman harga per NFT
  feeRecipient: E('FEE_RECIPIENT', ''),
  allowlistUrl: E('ALLOWLIST_URL', ''),
  allowlistFile: E('ALLOWLIST_FILE', ''),
  osSlug: E('OPENSEA_SLUG', 'spacerz-rh'),
  useOpensea: ON('USE_OPENSEA', true),
  osCookie: E('OPENSEA_COOKIE', ''),
  timeoutMs: N('RPC_TIMEOUT_MS', 8000),
};
const PK = E('PRIVATE_KEY', '');

// ---------- tampilan ----------
const ts = () => new Date().toLocaleTimeString('id-ID', { hour12: false });
const say = (icon, msg) => console.log(`[${ts()}] ${icon} ${msg}`);
const info = (m) => say('ℹ️ ', m);
const ok = (m) => say('✅', m);
const warn = (m) => say('⚠️ ', m);
const bad = (m) => say('❌', m);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const eth = (w) => ethers.formatEther(w);
const bi = (x) => BigInt(x.toString());

// ---------- ABI ----------
const MP = '(uint256 mintPrice,uint256 maxTotalMintableByWallet,uint256 startTime,uint256 endTime,uint256 dropStageIndex,uint256 maxTokenSupplyForStage,uint256 feeBps,bool restrictFeeRecipients)';
const SEADROP_ABI = [
  'function mintPublic(address nftContract,address feeRecipient,address minterIfNotPayer,uint256 quantity) payable',
  `function mintAllowList(address nftContract,address feeRecipient,address minterIfNotPayer,uint256 quantity,${MP} mintParams,bytes32[] proof) payable`,
  `function mintSigned(address nftContract,address feeRecipient,address minterIfNotPayer,uint256 quantity,${MP} mintParams,uint256 salt,bytes signature) payable`,
  'function getPublicDrop(address) view returns (tuple(uint80 mintPrice,uint48 startTime,uint48 endTime,uint16 maxTotalMintableByWallet,uint16 feeBps,bool restrictFeeRecipients))',
  'function getAllowListMerkleRoot(address) view returns (bytes32)',
  'function getAllowedFeeRecipients(address) view returns (address[])',
  'function getSigners(address) view returns (address[])',
  'function getSignedMintValidationParams(address,address) view returns (tuple(uint80 minMintPrice,uint24 maxMaxTotalMintableByWallet,uint40 minStartTime,uint40 maxEndTime,uint40 maxMaxTokenSupplyForStage,uint16 minFeeBps,uint16 maxFeeBps))',
  'error NotActive(uint256 currentTimestamp,uint256 startTimestamp,uint256 endTimestamp)',
  'error MintQuantityCannotBeZero()',
  'error MintQuantityExceedsMaxMintedPerWallet(uint256 total,uint256 allowed)',
  'error MintQuantityExceedsMaxSupply(uint256 total,uint256 maxSupply)',
  'error MintQuantityExceedsMaxTokenSupplyForStage(uint256 total,uint256 maxTokenSupplyForStage)',
  'error FeeRecipientCannotBeZeroAddress()',
  'error FeeRecipientNotPresent()',
  'error FeeRecipientNotAllowed()',
  'error InvalidProof()',
  'error InvalidFeeBps(uint256 feeBps)',
  'error IncorrectPayment(uint256 got,uint256 want)',
  'error PayerNotAllowed()',
  'error SignerNotPresent()',
  'error InvalidSignature(address recoveredSigner)',
  'error SignatureAlreadyUsed()',
  'error OnlyINonFungibleSeaDropToken(address sender)',
  'error InvalidSignedMintPrice(uint256 got,uint256 minimumOrMaximum)',
  'error InvalidSignedMaxTotalMintableByWallet(uint256 got,uint256 maximum)',
  'error InvalidSignedStartTime(uint256 got,uint256 minimum)',
  'error InvalidSignedEndTime(uint256 got,uint256 maximum)',
  'error InvalidSignedMaxTokenSupplyForStage(uint256 got,uint256 maximum)',
  'error InvalidSignedFeeBps(uint256 got,uint256 minimumOrMaximum)',
  'error SignedMintsMustRestrictFeeRecipients()',
  'error NotEnoughSupply()',
  'error MintERC2309QuantityExceedsLimit()',
  'error NotMintable()',
];
const IFACE = new ethers.Interface(SEADROP_ABI);
const TRANSFER_TOPIC = ethers.id('Transfer(address,address,uint256)');
const OS_FEE_RECIPIENT = '0x0000a26b00c1F0DF003000390027140000fAa719';
const ZERO = ethers.ZeroAddress;
const MPTYPE = ['uint256', 'uint256', 'uint256', 'uint256', 'uint256', 'uint256', 'uint256', 'bool'];

// ---------- RPC mentah (failover + timeout) ----------
let rpcId = 1;
async function rpcOne(url, method, params) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), CFG.timeoutMs);
  try {
    const r = await fetch(url, {
      method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: rpcId++, method, params }),
    });
    const txt = await r.text();
    let j; try { j = JSON.parse(txt); } catch { throw Object.assign(new Error(`RPC ${r.status}: ${txt.slice(0, 120)}`), { transient: true }); }
    if (j.error) { const e = new Error(j.error.message || 'rpc error'); e.rpc = j.error; throw e; }
    return j.result;
  } catch (e) {
    if (e.name === 'AbortError') { e.message = 'RPC timeout'; e.transient = true; }
    else if (!e.rpc) e.transient = true;
    throw e;
  } finally { clearTimeout(t); }
}
async function rpc(method, params = []) {
  let last;
  for (let round = 0; round < 2; round++) {
    for (const url of CFG.rpcs) {
      try { return await rpcOne(url, method, params); }
      catch (e) { if (e.rpc) throw e; last = e; }   // error dari kontrak/EVM: jangan ganti RPC
    }
    await wait(150);
  }
  throw last;
}
// kirim transaksi ke SEMUA RPC sekaligus (lebih cepat & aman)
async function broadcast(raw) {
  const res = await Promise.allSettled(CFG.rpcs.map((u) => rpcOne(u, 'eth_sendRawTransaction', [raw])));
  const good = res.find((r) => r.status === 'fulfilled');
  if (good) return good.value;
  const err = res[0].reason;
  throw err;
}

// ---------- baca revert ----------
function revertData(e) {
  const d = e?.rpc?.data ?? e?.data;
  if (typeof d === 'string' && d.startsWith('0x')) return d;
  if (d && typeof d.data === 'string') return d.data;
  return null;
}
const FATAL = new Set(['MintQuantityExceedsMaxMintedPerWallet', 'MintQuantityExceedsMaxSupply', 'MintQuantityExceedsMaxTokenSupplyForStage', 'MintQuantityCannotBeZero', 'SignatureAlreadyUsed']);
function explain(e) {
  const data = revertData(e);
  let name = null, args = [];
  if (data && data.length >= 10) {
    try { const p = IFACE.parseError(data); name = p.name; args = p.args; } catch { /* unknown */ }
  }
  const raw = (e?.rpc?.message || e?.message || '').toLowerCase();
  if (!name) {
    if (raw.includes('insufficient funds')) return { code: 'SALDO', fatal: true, msg: 'Saldo ETH tidak cukup (harga mint + gas). Isi saldo dulu.' };
    if (raw.includes('nonce')) return { code: 'NONCE', fatal: false, msg: 'Nonce bentrok, ambil ulang nonce.' };
    if (raw.includes('underpriced') || raw.includes('fee cap')) return { code: 'GAS', fatal: false, msg: 'Gas terlalu rendah, naikkan gas.' };
    return { code: 'UNKNOWN', fatal: false, msg: `Gagal: ${e?.rpc?.message || e?.message || e}` };
  }
  const M = {
    NotActive: () => `Mint belum dibuka / sudah ditutup (sekarang ${args[0]}, buka ${args[1]}, tutup ${args[2]}).`,
    MintQuantityExceedsMaxMintedPerWallet: () => `Jatah per wallet habis (sudah ${args[0]} dari maks ${args[1]}).`,
    MintQuantityExceedsMaxSupply: () => 'Supply habis (sold out).',
    MintQuantityExceedsMaxTokenSupplyForStage: () => 'Jatah stage ini sudah habis.',
    InvalidProof: () => 'Wallet tidak ada di whitelist (proof tidak cocok).',
    IncorrectPayment: () => `Harga salah (kirim ${args[0]} wei, seharusnya ${args[1]} wei).`,
    FeeRecipientNotAllowed: () => 'Fee recipient tidak diizinkan.',
    FeeRecipientNotPresent: () => 'Fee recipient tidak diizinkan.',
    SignerNotPresent: () => 'Signer tidak terdaftar.',
    InvalidSignature: () => 'Tanda tangan (signature) tidak valid.',
    SignatureAlreadyUsed: () => 'Signature sudah dipakai.',
    PayerNotAllowed: () => 'Payer tidak diizinkan.',
  };
  return { code: name, fatal: FATAL.has(name), msg: (M[name] ? M[name]() : `Revert: ${name}`) };
}

// ---------- merkle (kalau list whitelist tidak menyertakan proof) ----------
const abi = ethers.AbiCoder.defaultAbiCoder();
const hp = (a, b) => (a.toLowerCase() < b.toLowerCase() ? ethers.keccak256(ethers.concat([a, b])) : ethers.keccak256(ethers.concat([b, a])));
function leafOf(addr, mp) { return ethers.keccak256(abi.encode(['address', `tuple(${MPTYPE.join(',')})`], [addr, mp])); }
function buildProof(leaves, index) {
  let layer = leaves.slice(), idx = index; const proof = [];
  while (layer.length > 1) {
    const next = [];
    for (let i = 0; i < layer.length; i += 2) {
      if (i + 1 < layer.length) next.push(hp(layer[i], layer[i + 1])); else next.push(layer[i]);
    }
    const sib = idx ^ 1;
    if (sib < layer.length) proof.push(layer[sib]);
    idx = Math.floor(idx / 2); layer = next;
  }
  return { proof, root: layer[0] };
}
function verifyProof(proof, root, leaf) { let h = leaf; for (const p of proof) h = hp(h, p); return h.toLowerCase() === root.toLowerCase(); }
const toMP = (m) => [bi(m.mintPrice ?? 0), bi(m.maxTotalMintableByWallet ?? 0), bi(m.startTime ?? 0), bi(m.endTime ?? 0), bi(m.dropStageIndex ?? 0), bi(m.maxTokenSupplyForStage ?? 0), bi(m.feeBps ?? 0), Boolean(m.restrictFeeRecipients ?? false)];

// ---------- whitelist (merkle) ----------
const normUri = (u) => (u.startsWith('ipfs://') ? 'https://ipfs.io/ipfs/' + u.slice(7).replace(/^ipfs\//, '') : u);
async function findAllowListUri() {
  const topic0 = ethers.id('AllowListUpdated(address,bytes32,bytes32,string[],string)');
  const logs = await rpc('eth_getLogs', [{ address: CFG.seadrop, topics: [topic0, ethers.zeroPadValue(CFG.contract, 32)], fromBlock: '0x0', toBlock: 'latest' }]);
  if (!logs.length) return null;
  const last = logs[logs.length - 1];
  const [, uri] = abi.decode(['string[]', 'string'], last.data);
  return uri || null;
}
async function loadAllowListJson() {
  if (CFG.allowlistFile) return JSON.parse(fs.readFileSync(path.resolve(__dirname, CFG.allowlistFile), 'utf8'));
  let uri = CFG.allowlistUrl || (await findAllowListUri());
  if (!uri) return null;
  const urls = uri.startsWith('ipfs://') ? ['https://ipfs.io/ipfs/', 'https://cloudflare-ipfs.com/ipfs/', 'https://dweb.link/ipfs/'].map((g) => g + uri.slice(7).replace(/^ipfs\//, '')) : [uri];
  let last;
  for (const u of urls) {
    try { const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(10000) }); if (r.ok) return await r.json(); last = new Error('HTTP ' + r.status); } catch (e) { last = e; }
  }
  throw last;
}
// cari baris milik wallet. Return {mintParams(array), proof[]} atau null
function entryFor(json, addr, root) {
  const list = Array.isArray(json) ? json : json.allowList || json.allowlist || json.merkleTree || json.entries || json.leaves || [];
  const me = addr.toLowerCase();
  const rows = list.map((e) => (Array.isArray(e) ? { address: e[0], mintParams: { mintPrice: e[1], maxTotalMintableByWallet: e[2], startTime: e[3], endTime: e[4], dropStageIndex: e[5], maxTokenSupplyForStage: e[6], feeBps: e[7], restrictFeeRecipients: e[8] } } : e));
  const idx = rows.findIndex((r) => String(r.address || r.minter || r.wallet || '').toLowerCase() === me);
  if (idx < 0) return null;
  const r = rows[idx];
  const mp = toMP(r.mintParams || r.params || r);
  let proof = r.proof || r.proofs;
  if (!Array.isArray(proof)) {                       // hitung sendiri
    const leaves = rows.map((x) => leafOf(ethers.getAddress(String(x.address || x.minter || x.wallet).toLowerCase()), toMP(x.mintParams || x.params || x)));
    const t = buildProof(leaves, idx); proof = t.proof;
  }
  const leaf = leafOf(ethers.getAddress(me), mp);
  if (root && !verifyProof(proof, root, leaf)) throw new Error('Proof tidak cocok dengan merkle root di kontrak (data whitelist salah/berubah).');
  return { mp, proof };
}

// ---------- OpenSea (opsional): minta tx siap-kirim ke server OpenSea ----------
const GQL = 'https://gql.opensea.io/graphql';
const TL_QUERY = 'query MintActionTimelineQuery($address: Address! $fromAssets: [AssetQuantityInput!]! $toAssets: [AssetQuantityInput!]! $recipient: Address) { swap(address: $address fromAssets: $fromAssets toAssets: $toAssets recipient: $recipient action: MINT) { actions { __typename ... on TransactionAction { transactionSubmissionData { to data value chain { networkId identifier } } } } errors { __typename } } }';
async function openseaBuild(wallet) {
  const { createHash } = require('crypto');
  const hash = createHash('sha256').update(TL_QUERY).digest('hex');
  const headers = { 'content-type': 'application/json', 'x-app-id': 'os2-web', origin: 'https://opensea.io', referer: 'https://opensea.io/', 'user-agent': 'Mozilla/5.0' };
  if (CFG.osCookie) headers.cookie = CFG.osCookie;
  const variables = { address: wallet, capabilities: { eip7702: false }, fromAssets: [{ asset: { chain: 'robinhood', contractAddress: ZERO } }], toAssets: [{ asset: { chain: 'robinhood', contractAddress: CFG.contract, tokenId: '0' }, quantity: String(CFG.quantity) }] };
  const r = await fetch(GQL, { method: 'POST', headers, signal: AbortSignal.timeout(6000), body: JSON.stringify({ operationName: 'MintActionTimelineQuery', query: TL_QUERY, variables, extensions: { persistedQuery: { version: 1, sha256Hash: hash } } }) });
  const j = await r.json();
  const swap = j?.data?.swap;
  const act = (swap?.actions || []).find((a) => a.transactionSubmissionData);
  if (!act) {
    const reason = (swap?.errors || []).map((x) => x.__typename).filter(Boolean)[0] || (j?.errors || []).map((x) => x.message)[0] || 'tidak ada tx dari OpenSea';
    throw new Error('OpenSea: ' + reason);
  }
  const t = act.transactionSubmissionData;
  return { to: ethers.getAddress(t.to), data: t.data, value: bi(t.value || 0) };
}

// ---------- state on-chain ----------
async function readState(minter) {
  const call = async (fn, args) => IFACE.decodeFunctionResult(fn, await rpc('eth_call', [{ to: CFG.seadrop, data: IFACE.encodeFunctionData(fn, args) }, 'latest']));
  const [pd, root, fees, signers, blk] = await Promise.all([
    call('getPublicDrop', [CFG.contract]), call('getAllowListMerkleRoot', [CFG.contract]),
    call('getAllowedFeeRecipients', [CFG.contract]), call('getSigners', [CFG.contract]), rpc('eth_getBlockByNumber', ['latest', false]),
  ]);
  const p = pd[0];
  let signedStart = 0n;
  for (const s of signers[0]) {
    try { const v = await call('getSignedMintValidationParams', [CFG.contract, s]); const st = bi(v[0].minStartTime); if (st > 0n && (signedStart === 0n || st < signedStart)) signedStart = st; } catch { /* abaikan */ }
  }
  return {
    pub: { price: bi(p.mintPrice), start: bi(p.startTime), end: bi(p.endTime), maxWallet: bi(p.maxTotalMintableByWallet), feeBps: bi(p.feeBps), restrict: p.restrictFeeRecipients },
    root: root[0], fees: [...fees[0]], signers: [...signers[0]], signedStart,
    now: BigInt(Math.max(Number(BigInt(blk.timestamp)), Math.floor(Date.now() / 1000) - 5)),
    baseFee: blk.baseFeePerGas ? BigInt(blk.baseFeePerGas) : null,
  };
}

// ---------- susun rencana mint ----------
const pickFee = (st) => ethers.getAddress((CFG.feeRecipient || st.fees[0] || OS_FEE_RECIPIENT).toLowerCase());
function planPublic(st, minter) {
  if (st.pub.start === 0n) return null;
  const data = IFACE.encodeFunctionData('mintPublic', [CFG.contract, pickFee(st), ZERO, CFG.quantity]);
  return { kind: 'public', label: 'PUBLIC', to: CFG.seadrop, data, value: st.pub.price * CFG.quantity, price: st.pub.price, start: st.pub.start, end: st.pub.end };
}
function planAllow(st, entry) {
  const [price, , start, end] = entry.mp;
  const data = IFACE.encodeFunctionData('mintAllowList', [CFG.contract, pickFee(st), ZERO, CFG.quantity, entry.mp, entry.proof]);
  return { kind: 'allowlist', label: 'WHITELIST (merkle)', to: CFG.seadrop, data, value: price * CFG.quantity, price, start, end };
}
function safetyCheck(plan, minter) {
  const max = ethers.parseEther(CFG.maxPriceEth);
  if (plan.to.toLowerCase() !== CFG.seadrop.toLowerCase()) throw new Error('Tujuan transaksi bukan kontrak SeaDrop yang dikenal. DIBATALKAN demi keamanan.');
  if (plan.value > max * CFG.quantity) throw new Error(`Harga ${eth(plan.value)} ETH melebihi batas aman MAX_PRICE_ETH (${CFG.maxPriceEth}/NFT). DIBATALKAN.`);
  let d;
  try { d = IFACE.parseTransaction({ data: plan.data }); } catch { throw new Error('Calldata tidak dikenal. DIBATALKAN.'); }
  if (!['mintPublic', 'mintAllowList', 'mintSigned'].includes(d.name)) throw new Error('Fungsi tidak dikenal: ' + d.name);
  if (String(d.args[0]).toLowerCase() !== CFG.contract.toLowerCase()) throw new Error('NFT contract di calldata berbeda. DIBATALKAN.');
  const rcpt = String(d.args[2]);
  if (rcpt !== ZERO && rcpt.toLowerCase() !== minter.toLowerCase()) throw new Error('Penerima NFT bukan wallet kamu. DIBATALKAN.');
  if (bi(d.args[3]) !== CFG.quantity) throw new Error('Jumlah di calldata berbeda dari QUANTITY. DIBATALKAN.');
}

// ---------- simulasi ----------
async function simulate(plan, minter) {
  const tx = { from: minter, to: plan.to, data: plan.data, value: '0x' + plan.value.toString(16) };
  const over = CFG.dry ? { [minter]: { balance: '0x' + (10n ** 21n).toString(16) } } : null;   // dry-run: pura-pura punya saldo
  const args = over ? [tx, 'latest', over] : [tx, 'latest'];
  try { await rpc('eth_call', args); } catch (e) {
    if (over && /override|param|invalid/i.test(e?.rpc?.message || e.message || '') && !revertData(e)) { await rpc('eth_call', [tx, 'latest']); }
    else throw e;
  }
  let gas;
  try { gas = bi(await rpc('eth_estimateGas', args)); } catch (e) { if (revertData(e)) throw e; gas = 0n; }
  return gas;
}

// ---------- kirim ----------
async function sendMint(wallet, plan, gasEst, st) {
  const tip = ethers.parseUnits(CFG.tipGwei, 'gwei');
  let base = st.baseFee ?? bi(await rpc('eth_gasPrice'));
  const maxFee = (base * BigInt(100 + CFG.feeBumpPct)) / 100n + tip;
  const gas = CFG.gasLimit ? BigInt(CFG.gasLimit) : ((gasEst || 600000n) * BigInt(100 + CFG.gasBumpPct)) / 100n;
  const nonce = Number(BigInt(await rpc('eth_getTransactionCount', [wallet.address, 'pending'])));
  const tx = { type: 2, chainId: CFG.chainId, nonce, to: plan.to, data: plan.data, value: plan.value, gasLimit: gas, maxFeePerGas: maxFee, maxPriorityFeePerGas: tip };
  const raw = await wallet.signTransaction(tx);
  const hash = await broadcast(raw);
  return { hash, nonce, gas, maxFee };
}
async function waitReceipt(hash, ms = 60000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { const r = await rpc('eth_getTransactionReceipt', [hash]); if (r) return r; } catch { /* lanjut */ }
    await wait(500);
  }
  return null;
}
function tokenIds(rc, minter) {
  return rc.logs.filter((l) => l.address.toLowerCase() === CFG.contract.toLowerCase() && l.topics[0] === TRANSFER_TOPIC && l.topics.length === 4 && ethers.getAddress('0x' + l.topics[2].slice(26)) === minter).map((l) => BigInt(l.topics[3]).toString());
}

// ---------- utama ----------
async function main() {
  console.log('==================================================');
  console.log('   SPACERZ MINT BOT  -  Robinhood Chain');
  console.log('==================================================');
  if (!PK || /^0x?(your|isi|xxx)/i.test(PK) || !/^(0x)?[0-9a-fA-F]{64}$/.test(PK.trim())) {
    bad('PRIVATE_KEY di file .env belum diisi / formatnya salah (harus 64 karakter hex). Buka PANDUAN.md langkah 6.');
    process.exit(1);
  }
  const wallet = new ethers.Wallet(PK.trim().startsWith('0x') ? PK.trim() : '0x' + PK.trim());
  const me = wallet.address;
  info(`Mode        : ${CFG.dry ? 'LATIHAN (DRY_RUN) - tidak ada transaksi dikirim' : '🔥 MINT ASLI - transaksi akan dikirim!'}`);
  info(`Wallet      : ${me}`);
  info(`NFT         : ${CFG.contract}`);
  info(`Jumlah mint : ${CFG.quantity}   Stage: ${CFG.stage}`);

  const cid = Number(BigInt(await rpc('eth_chainId')));
  if (cid !== CFG.chainId) { bad(`Chain ID RPC = ${cid}, seharusnya ${CFG.chainId} (Robinhood Chain). Cek RPC_URL.`); process.exit(1); }
  ok(`Terhubung ke Robinhood Chain (chainId ${cid}).`);
  if ((await rpc('eth_getCode', [CFG.contract, 'latest'])) === '0x') { bad('Alamat NFT tidak ada kontraknya. Cek CONTRACT.'); process.exit(1); }
  if ((await rpc('eth_getCode', [CFG.seadrop, 'latest'])) === '0x') { bad('Kontrak SeaDrop tidak ditemukan. Cek SEADROP.'); process.exit(1); }
  const bal = bi(await rpc('eth_getBalance', [me, 'latest']));
  info(`Saldo       : ${eth(bal)} ETH`);

  if (CFG.startAt) {
    const t = Date.parse(CFG.startAt);
    if (!Number.isNaN(t)) info(`Target buka : ${new Date(t).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB`);
  }

  let allowCache = { entry: null, tried: 0, root: null, note: '' };
  let attempts = 0, lastStatus = '', lastOS = 0;

  for (;;) {
    let st;
    try { st = await readState(me); } catch (e) { warn('RPC lambat/gagal, coba lagi... ' + (e.message || e)); await wait(500); continue; }

    // jadwal kasar: tunggu sampai mendekati START_AT
    if (CFG.startAt && !CFG.dry) {
      const left = Date.parse(CFG.startAt) - Date.now();
      if (left > 20000) { say('⏳', `Menunggu jadwal... sisa ${Math.round(left / 60000)} menit. (Biarkan Termux tetap terbuka)`); await wait(Math.min(left - 15000, 30000)); continue; }
    }

    const plans = [];
    const want = (k) => CFG.stage === 'auto' || CFG.stage === k;

    // whitelist merkle
    if (want('allowlist') && st.root !== ethers.ZeroHash) {
      if (st.root !== allowCache.root) allowCache = { entry: null, tried: 0, root: st.root, note: '' };
      if (!allowCache.entry && Date.now() - allowCache.tried > 15000) {
        allowCache.tried = Date.now();
        try {
          const json = await loadAllowListJson();
          if (!json) allowCache.note = 'daftar whitelist (allowListURI) belum ditemukan';
          else { const en = entryFor(json, me, st.root); if (en) { allowCache.entry = en; ok('Wallet kamu ditemukan di whitelist (merkle).'); } else allowCache.note = 'wallet kamu tidak ada di daftar whitelist merkle'; }
        } catch (e) { allowCache.note = 'gagal ambil whitelist: ' + e.message; }
      }
      if (allowCache.entry) plans.push(planAllow(st, allowCache.entry));
    }
    // OpenSea (signed / GTD / FCFS)
    const osRelevant = want('opensea') && CFG.useOpensea && (st.signers.length > 0 || CFG.stage === 'opensea');
    if (osRelevant && Date.now() - lastOS >= 900) {
      lastOS = Date.now();
      try { const t = await openseaBuild(me); plans.push({ kind: 'opensea', label: 'OPENSEA (GTD/FCFS)', to: t.to, data: t.data, value: t.value, price: t.value / CFG.quantity, start: 0n, end: 0n }); }
      catch (e) { if (!/NotMinting|NotActive|not.?eligible/i.test(e.message)) st.osNote = e.message; else st.osNote = e.message; }
    }
    // public
    if (want('public')) { const p = planPublic(st, me); if (p) plans.push(p); }

    // status ringkas
    const cfgd = st.pub.start > 0n || st.root !== ethers.ZeroHash || st.signers.length > 0;
    const status = cfgd
      ? `Mint sudah di-set. Public: ${st.pub.start > 0n ? new Date(Number(st.pub.start) * 1000).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) + ' WIB @ ' + eth(st.pub.price) + ' ETH' : 'belum'} | Whitelist merkle: ${st.root !== ethers.ZeroHash ? (allowCache.entry ? 'ya (wallet ada)' : 'ada (' + (allowCache.note || 'cek...') + ')') : 'belum'} | OpenSea signer: ${st.signers.length ? 'ya' : 'belum'}${st.osNote ? ' | ' + st.osNote.slice(0, 60) : ''}`
      : 'Belum dibuka: tim belum mengatur jadwal/harga mint di kontrak. Bot terus menunggu...';
    if (status !== lastStatus) { info(status); lastStatus = status; }

    let fired = false;
    for (const plan of plans) {
      const bigPause = plan.start > 0n && plan.start > st.now + 3n;
      if (bigPause && !CFG.dry) continue;                              // belum waktunya; tunggu
      try {
        safetyCheck(plan, me);
        const gasEst = await simulate(plan, me);
        say('🟢', `${plan.label} BISA DI-MINT sekarang! Harga ${eth(plan.price)} ETH x ${CFG.quantity}.`);
        if (CFG.dry) { ok(`SIMULASI BERHASIL (estimasi gas ${gasEst}). Mode latihan: tidak mengirim transaksi.`); fired = true; break; }
        if (bal < plan.value) warn('Saldo mungkin kurang untuk harga + gas!');
        attempts++;
        say('🚀', `Mengirim transaksi mint (percobaan ${attempts}/${CFG.maxAttempts})...`);
        const sent = await sendMint(wallet, plan, gasEst, st);
        info(`Terkirim: ${sent.hash}  (gas ${sent.gas}, tip ${CFG.tipGwei} gwei)`);
        const rc = await waitReceipt(sent.hash);
        if (!rc) { warn('Belum ada konfirmasi dalam 60 detik. Cek hash di explorer, jangan kirim ulang dulu.'); process.exit(2); }
        if (BigInt(rc.status) === 1n) {
          const ids = tokenIds(rc, me);
          ok(`🎉 MINT BERHASIL! Token ID: ${ids.length ? ids.join(', ') : '(lihat explorer)'}`);
          info(`Lihat: https://robinhoodchain.blockscout.com/tx/${sent.hash}`);
          process.exit(0);
        }
        bad('Transaksi masuk tapi gagal (revert). Mencoba lagi...');
        fired = true; break;
      } catch (e) {
        const x = explain(e);
        if (x.code === 'NotActive' || /OpenSea:.*(NotMinting|NotActive)/i.test(e.message)) { /* belum buka, wajar */ }
        else if (x.fatal) { bad(x.msg); if (!CFG.dry) process.exit(3); }
        else if (plan.kind) say('⏳', `${plan.label}: ${x.code === 'UNKNOWN' ? e.message : x.msg}`);
        if (/DIBATALKAN/.test(e.message)) { bad(e.message); process.exit(4); }
        if (attempts >= CFG.maxAttempts) { bad('Batas percobaan tercapai. Berhenti.'); process.exit(5); }
      }
    }
    if (CFG.dry) {
      if (!fired) info('LATIHAN SELESAI: belum ada mint yang bisa dijalankan sekarang (wajar kalau mint belum dibuka). Konfigurasi & koneksi sudah dicek.');
      if (!ON('DRY_LOOP', false)) process.exit(0);
    }
    if (attempts >= CFG.maxAttempts) { bad('Batas percobaan tercapai. Berhenti.'); process.exit(5); }
    await wait(cfgd ? CFG.pollMs : CFG.idlePollMs);
  }
}
process.on('unhandledRejection', (e) => { bad('Error: ' + (e?.message || e)); });
if (require.main === module) main().catch((e) => { bad('Error fatal: ' + (e?.message || e)); process.exit(1); });
module.exports = { buildProof, verifyProof, leafOf, entryFor, explain, IFACE };
