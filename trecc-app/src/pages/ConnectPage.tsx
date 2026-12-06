import { useState } from "react";
import { motion } from "framer-motion";
import Navbar from "../components/Navbar";

// Connect an AI agent to a TRECC account: the owner signs in with the wallet that holds the account NFT, TRECC checks
// the NFT on-chain, and hands back a Connect key for that one account, for Claude or any MCP agent.

const API = import.meta.env.VITE_TRECC_CONNECT_API ?? "http://localhost:3001";
const ETHERSCAN = "https://sepolia.etherscan.io";
/** The test USDC TRECC accounts hold on Sepolia */
const USDC = "0x5Bc3ccFc46f9faEf5F772789b476a8aBf874b6A7";
const CHAIN_ID = 11155111;
const MCP_PATH = "/Users/aakashjaiswal/eth-global-agentic-markets/mcp/dist/index.js";
/** What the page shows: the connector is built from the public repo, wherever the user put it */
const SHOWN_PATH = "/path/to/trecc-mcp/dist/index.js";
const NODE = "/opt/homebrew/bin/node";
const REPO = "https://github.com/TRECC-eth/eth-global-agentic-markets/tree/main/mcp";

interface Account {
  deploymentId: string;
  name: string;
  agentId: string;
  nft: { contract: string; id: string };
  safe: string;
  owner: string;
  credit: number;
  deposit: number;
  connectKey: string;
}

type Ethereum = { request(args: { method: string; params?: unknown[] }): Promise<unknown>; isMetaMask?: boolean; providers?: Ethereum[] };

// Several wallet extensions can fight over window.ethereum, so find MetaMask by name (EIP-6963), and fall back to
// whatever wallet is injected
const announced: { info: { rdns: string; name: string }; provider: Ethereum }[] = [];
if (typeof window !== "undefined") {
  window.addEventListener("eip6963:announceProvider", (e) => announced.push((e as CustomEvent).detail));
  window.dispatchEvent(new Event("eip6963:requestProvider"));
}
const ethereum = (): Ethereum | undefined => {
  const metamask = announced.find((w) => w.info.rdns === "io.metamask")?.provider;
  if (metamask) return metamask;
  const injected = (window as unknown as { ethereum?: Ethereum }).ethereum;
  return injected?.providers?.find((p) => p.isMetaMask) ?? injected;
};

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const hex = (text: string) => "0x" + Array.from(new TextEncoder().encode(text), (b) => b.toString(16).padStart(2, "0")).join("");
const masked = (key: string) => key.slice(0, 14) + "•".repeat(16) + key.slice(-4);

const GUARDRAILS = [
  ["Token risk check", "Every token is inspected on-chain before money goes in"],
  ["Fair price", "Every swap is checked against Chainlink"],
  ["Spending limits", "Per trade and per day"],
  ["Nothing to steal", "There is no \"send\": a prompt injection has nothing to call"],
  ["On-chain guard", "The account's contracts refuse anything outside the rules"],
  ["You own it", "The account NFT and the deposit stay with your wallet"],
];

/** What opening an account does on-chain, in order (the deployment's steps) */
const OPEN_STEPS: [string, string, string | null][] = [
  ["accepted", "Accepted by TRECC", null],
  ["turnkey_wallet", "Created the agent's own signer (it never leaves TRECC)", null],
  ["safe_deployed", "Opened the agent's account (a smart contract wallet)", "safeDeployment"],
  ["guard_set", "Installed the guardrails on the account", "guardSet"],
  ["factory_removed", "Handed the account to the agent's signer", "factoryRemoved"],
  ["registered", "Sent the account's ownership token to your wallet", "registered"],
  ["collateral_deposited", "Your money in: 110 USDC (on testnet TRECC adds it for you)", "collateral"],
  ["borrowed", "Credit arrived: 500 USDC in the account", "borrowed"],
];

interface Opening {
  step: string;
  status: string;
  error: string | null;
  txHashes: Record<string, string>;
}

const fade = { initial: { opacity: 0, y: 24 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] as const } };

export default function ConnectPage() {
  const [wallet, setWallet] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [current, setCurrent] = useState<Account | null>(null);
  const [tab, setTab] = useState<"desktop" | "code">("desktop");
  const [keyCopied, setKeyCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [beta, setBeta] = useState("");
  const [opening, setOpening] = useState<Opening | null>(null);
  const [openForm, setOpenForm] = useState(false);
  const [addAmount, setAddAmount] = useState("50");
  const [added, setAdded] = useState<{ safe: string; tx: string } | null>(null);

  async function connect() {
    setError(null);
    const eth = ethereum();
    if (!eth) return setError("No browser wallet found. Install MetaMask and reload.");
    try {
      // Ask MetaMask to pick an account for this site first: without it, eth_requestAccounts can fail with
      // "wallet must have at least one account" when the site has never been connected
      await eth.request({ method: "wallet_requestPermissions", params: [{ eth_accounts: {} }] }).catch(() => null);
      const [address] = (await eth.request({ method: "eth_requestAccounts" })) as string[];
      if (!address) throw new Error("Unlock MetaMask and choose an account.");
      setWallet(address);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function signIn() {
    if (!wallet) return;
    setError(null);
    setBusy(true);
    try {
      const message = [
        "TRECC Connect login",
        `Wallet: ${wallet}`,
        `Chain ID: ${CHAIN_ID}`,
        `Nonce: ${crypto.randomUUID()}`,
        `Expires: ${new Date(Date.now() + 5 * 60_000).toISOString()}`,
      ].join("\n");
      const signature = await ethereum()!.request({ method: "personal_sign", params: [hex(message), wallet] });
      const res = await fetch(`${API}/api/connect/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message, signature }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? `Sign-in failed (${res.status})`);
      setAccounts(body.accounts);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // Open a new account: the wallet signs once, TRECC opens it on-chain and sends the ownership token to this wallet
  async function openAccount() {
    if (!wallet) return;
    setError(null);
    if (!beta.trim()) return setError("Enter your beta access code.");
    setBusy(true);
    try {
      const template = await (await fetch(`${API}/connect/template.json`)).json();
      const message = [
        "TRECC agent deployment",
        `Fingerprint: ${template.fingerprint}`,
        `Chain ID: ${CHAIN_ID}`,
        `Nonce: ${crypto.randomUUID()}`,
        `Expires: ${new Date(Date.now() + 10 * 60_000).toISOString()}`,
      ].join("\n");
      const signature = await ethereum()!.request({ method: "personal_sign", params: [hex(message), wallet] });
      const res = await fetch(`${API}/api/deployments`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-trecc-beta-code": beta.trim() },
        body: JSON.stringify({ manifest: template.manifest, code: template.code, message, signature }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? `Opening the account failed (${res.status})`);
      const id = (body.deployment ?? body).id as string;
      setOpening({ step: "accepted", status: "pending", error: null, txHashes: {} });
      setBusy(false);
      for (;;) {
        await new Promise((r) => setTimeout(r, 2500));
        const r = await fetch(`${API}/api/deployments/${id}`, { headers: { "x-trecc-beta-code": beta.trim() } });
        if (!r.ok) continue;
        const d = await r.json();
        setOpening({ step: d.step, status: d.status, error: d.error, txHashes: d.txHashes ?? {} });
        if (d.status === "failed") throw new Error(d.error ?? "Opening the account failed.");
        if (d.status === "registered" && d.step === "borrowed") break;
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // Add the owner's own money: a plain USDC transfer from the wallet into the agent's account
  async function addMoney(safe: string) {
    if (!wallet) return;
    setError(null);
    const units = Math.round(Number(addAmount) * 1e6);
    if (!(units > 0)) return setError("Enter how much USDC to add.");
    setBusy(true);
    try {
      const eth = ethereum()!;
      await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0xaa36a7" }] }).catch(() => null);
      const data = "0xa9059cbb" + safe.slice(2).toLowerCase().padStart(64, "0") + units.toString(16).padStart(64, "0");
      const tx = (await eth.request({ method: "eth_sendTransaction", params: [{ from: wallet, to: USDC, data }] })) as string;
      setAdded({ safe, tx });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // Copy gives this Mac's real paths; the page shows neutral ones
  const snippet = (key: string, path = MCP_PATH, node = NODE) =>
    tab === "desktop"
      ? JSON.stringify({ mcpServers: { trecc: { command: node, args: [path], env: { TRECC_CONNECT_KEY: key, TRECC_CONNECT_URL: "http://localhost:3001" } } } }, null, 2)
      : `claude mcp add trecc -e TRECC_CONNECT_KEY=${key} -- node ${path}`;

  async function copyKey() {
    if (!current) return;
    await navigator.clipboard.writeText(current.connectKey);
    setKeyCopied(true);
    setTimeout(() => setKeyCopied(false), 1500);
  }

  async function copy() {
    if (!current) return;
    await navigator.clipboard.writeText(snippet(current.connectKey));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const card = "rounded-2xl border border-white/10 bg-[#0A0A0A] p-6";
  const primary = "inline-flex items-center justify-center rounded-full bg-steel text-black px-6 py-2.5 text-sm font-semibold border border-white/50 hover:brightness-125 transition disabled:opacity-50";
  const secondary = "inline-flex items-center justify-center rounded-full border border-white/15 text-white px-5 py-2 text-sm font-medium hover:bg-white/5 transition";

  return (
    <div className="min-h-screen w-full bg-[#030303] text-white font-sans relative overflow-x-hidden">
      <Navbar isLightMode={false} />

      <main className="relative z-10 min-h-screen px-6 pt-32 pb-20">
        <div className="mx-auto w-full max-w-4xl">
          <motion.div {...fade} className="mb-10">
            <div className="flex items-center gap-2 mb-4">
              {wallet && <span className="rounded-full border border-emerald-500/30 px-3 py-1 text-xs text-emerald-400">{short(wallet)}</span>}
            </div>
            <h1 className="text-4xl md:text-5xl font-semibold tracking-tight mb-4">Connect your AI agent</h1>
            <p className="text-[#8A8D93] text-lg max-w-2xl leading-relaxed">
              Give Claude, or any agent that speaks MCP, your TRECC margin account: your deposit plus credit, to trade and invest
              from, under guardrails it can't break. Your wallet owns the account. The agent never holds a key.
            </p>
          </motion.div>

          {/* 1. Connect the wallet */}
          {!wallet && (
            <motion.div {...fade}>
              <button className={primary} onClick={connect}>Connect wallet</button>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-12">
                {GUARDRAILS.map(([title, text]) => (
                  <div key={title} className="rounded-xl border border-white/10 p-4">
                    <div className="text-sm font-medium mb-1">{title}</div>
                    <div className="text-xs text-[#8A8D93] leading-relaxed">{text}</div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* 2. Sign in: prove the wallet holds the account NFT */}
          {wallet && !accounts && (
            <motion.div {...fade} className={card}>
              <h3 className="text-lg font-medium mb-1">Sign in with your wallet</h3>
              <p className="text-sm text-[#8A8D93] mb-5">
                TRECC checks on-chain which accounts this wallet owns, and connects your agent to that account only. New here? You can open one next. Signing is free.
              </p>
              <button className={primary} onClick={signIn} disabled={busy}>{busy ? "Waiting for your wallet…" : "Sign in"}</button>
            </motion.div>
          )}

          {/* 3. The accounts this wallet owns */}
          {accounts && !current && (
            <motion.div {...fade} className="space-y-4">
              <p className="text-sm text-[#8A8D93]">Accounts owned by {short(wallet!)}</p>
              {(accounts.length === 0 || openForm) && !opening && (
                <div className={card}>
                  <h3 className="text-lg font-medium mb-1">Open your agent's account</h3>
                  <p className="text-sm text-[#8A8D93] mb-5">
                    {accounts.length === 0 ? "This wallet doesn't own a TRECC account yet. " : ""}One signature opens it on-chain. Your agent can invest your own money and credit on top, and only this wallet owns it.
                  </p>
                  <div className="grid grid-cols-3 items-center text-center mb-6">
                    <div><div className="text-3xl font-semibold">110</div><div className="text-xs text-[#8A8D93] mt-1">Your money (USDC)</div></div>
                    <div className="text-2xl text-[#50545a]">+</div>
                    <div><div className="text-3xl font-semibold text-emerald-400">500</div><div className="text-xs text-[#8A8D93] mt-1">Credit (USDC)</div></div>
                  </div>
                  <div className="flex gap-3 items-center">
                    <input value={beta} onChange={(e) => setBeta(e.target.value)} placeholder="Beta access code" autoComplete="off"
                      className="flex-1 px-4 py-2.5 rounded-full bg-black border border-white/10 text-sm text-white placeholder:text-[#50545a] focus:outline-none focus:border-white/25" />
                    <button className={primary} onClick={openAccount} disabled={busy}>{busy ? "Waiting for your wallet…" : "Sign & open account"}</button>
                  </div>
                  <p className="text-xs text-[#50545a] mt-3">On testnet TRECC adds the 110 for you. Signing is free.</p>
                </div>
              )}
              {opening && (
                <div className={card}>
                  <h3 className="text-lg font-medium mb-4">{opening.status === "registered" && opening.step === "borrowed" ? "Your account is open" : "Opening your account…"}</h3>
                  <ul>
                    {OPEN_STEPS.map(([step, label, tx], i) => {
                      const reached = OPEN_STEPS.findIndex(([s2]) => s2 === opening.step);
                      const finished = opening.status === "registered" && opening.step === "borrowed";
                      const done = i <= reached;
                      const now = !done && i === reached + 1 && !finished && opening.status !== "failed";
                      const hash = tx ? opening.txHashes[tx] : undefined;
                      return (
                        <li key={step} className={`flex items-center gap-3 py-2.5 border-b border-white/5 text-sm ${done ? "text-white" : "text-[#50545a]"}`}>
                          <span className={`w-5 h-5 rounded-full grid place-items-center text-[10px] flex-none ${done ? "bg-emerald-400 text-black" : now ? "border-2 border-sky-400 border-t-transparent animate-spin" : "border border-white/15"}`}>{done ? "✓" : ""}</span>
                          {label}
                          {hash && <a href={`${ETHERSCAN}/tx/${hash}`} target="_blank" rel="noopener noreferrer" className="ml-auto text-xs text-sky-400 hover:underline">Etherscan ↗</a>}
                        </li>
                      );
                    })}
                  </ul>
                  {opening.status === "registered" && opening.step === "borrowed" && (
                    <button className={`${primary} mt-5`} onClick={() => { setOpening(null); setOpenForm(false); setAccounts(null); signIn(); }}>See my account</button>
                  )}
                </div>
              )}
              {!opening && accounts.map((a) => (
                <div key={a.deploymentId} className={card}>
                  <div className="flex items-center justify-between mb-6">
                    <div>
                      <div className="text-lg font-medium">{a.name}</div>
                      <div className="text-xs text-[#8A8D93]">Account #{a.agentId}</div>
                    </div>
                    <button className={primary} onClick={() => setCurrent(a)}>Connect to Claude</button>
                  </div>
                  <div className="grid grid-cols-3 items-center text-center mb-6">
                    <div><div className="text-3xl font-semibold">{a.deposit}</div><div className="text-xs text-[#8A8D93] mt-1">Your money (USDC)</div></div>
                    <div className="text-2xl text-[#50545a]">+</div>
                    <div><div className="text-3xl font-semibold text-emerald-400">{a.credit}</div><div className="text-xs text-[#8A8D93] mt-1">Credit (USDC)</div></div>
                  </div>
                  <div className="flex items-center gap-3 mb-6">
                    <input value={addAmount} onChange={(e) => setAddAmount(e.target.value)} inputMode="decimal"
                      className="w-28 px-4 py-2 rounded-full bg-black border border-white/10 text-sm text-white focus:outline-none focus:border-white/25" />
                    <button className={secondary} onClick={() => addMoney(a.safe)} disabled={busy}>Add your own money (USDC)</button>
                    {added?.safe === a.safe && (
                      <a href={`${ETHERSCAN}/tx/${added.tx}`} target="_blank" rel="noopener noreferrer" className="text-xs text-emerald-400 hover:underline">Added ✓ Etherscan ↗</a>
                    )}
                  </div>
                  <div className="divide-y divide-white/5 text-sm">
                    <Row label="Owner" value={`${short(a.owner)} (your wallet)`} />
                    <Row label="Agent's account (Safe)" value={short(a.safe)} href={`${ETHERSCAN}/address/${a.safe}`} />
                    <Row label="Ownership token (NFT, like a deed)" value={`#${a.nft.id}`} href={`${ETHERSCAN}/nft/${a.nft.contract}/${a.nft.id}`} />
                  </div>
                </div>
              ))}
              {accounts.length > 0 && !openForm && !opening && (
                <button className={secondary} onClick={() => setOpenForm(true)}>+ Open another account</button>
              )}
            </motion.div>
          )}

          {/* 4. The connector for this account */}
          {current && (
            <motion.div {...fade} className={card}>
              <h3 className="text-lg font-medium mb-1">Add TRECC to Claude</h3>
              <p className="text-sm text-[#8A8D93] mb-5">
                This key works only for {current.name} (account #{current.agentId}), and only inside its rules.
              </p>
              <ol className="space-y-4 mb-8">
                <li className="flex gap-4 items-start">
                  <span className="w-7 h-7 rounded-full border border-white/15 grid place-items-center text-xs flex-none">1</span>
                  <div className="flex-1">
                    <div className="text-sm mb-2">Download the TRECC extension for Claude Desktop</div>
                    <a href={`${API}/connect/TRECC.mcpb`} download="TRECC.mcpb" className={primary}>Download for Claude</a>
                  </div>
                </li>
                <li className="flex gap-4 items-start">
                  <span className="w-7 h-7 rounded-full border border-white/15 grid place-items-center text-xs flex-none">2</span>
                  <div className="text-sm">Open the file: Claude shows <b>Install TRECC</b>. Click Install.</div>
                </li>
                <li className="flex gap-4 items-start">
                  <span className="w-7 h-7 rounded-full border border-white/15 grid place-items-center text-xs flex-none">3</span>
                  <div className="flex-1">
                    <div className="text-sm mb-2">Paste your Connect key when Claude asks for it</div>
                    <div className="flex items-center gap-3">
                      <code className="rounded-lg border border-white/10 bg-black px-3 py-2 text-xs text-[#c9d4e5]">{masked(current.connectKey)}</code>
                      <button className={secondary} onClick={copyKey}>{keyCopied ? "Copied" : "Copy key"}</button>
                    </div>
                  </div>
                </li>
              </ol>
              <details className="mb-2">
                <summary className="text-sm text-[#8A8D93] cursor-pointer mb-3">Other agents (Claude Code, any MCP client)</summary>

              <div className="flex gap-2 mb-3">
                <button className={tab === "desktop" ? primary : secondary} onClick={() => setTab("desktop")}>Claude Desktop</button>
                <button className={tab === "code" ? primary : secondary} onClick={() => setTab("code")}>Claude Code / agents</button>
              </div>
              <pre className="rounded-xl border border-white/10 bg-black p-4 text-xs text-[#c9d4e5] overflow-auto mb-4">{snippet(masked(current.connectKey), SHOWN_PATH, "node")}</pre>
              <p className="text-xs text-[#8A8D93] mb-4">
                Get the connector from <a href={REPO} target="_blank" rel="noopener noreferrer" className="text-sky-400 hover:underline">github.com/TRECC-eth/eth-global-agentic-markets</a> (open source), then paste this into Claude.
              </p>
              <div className="flex items-center gap-3">
                <button className={primary} onClick={copy}>{copied ? "Copied" : "Copy"}</button>
                <button className={secondary} onClick={() => setCurrent(null)}>Back</button>
              </div>
              </details>
              <p className="text-xs text-[#8A8D93] mt-6">
                <span className="rounded-full border border-sky-500/30 text-sky-400 px-2 py-0.5 mr-2">Coming next</span>
                One link, no key: add <code>mcp.trecc.finance</code> in Claude and sign in with your wallet.
              </p>
            </motion.div>
          )}

          {error && <p className="text-sm text-red-400 mt-4">{error}</p>}
        </div>
      </main>
    </div>
  );
}

function Row({ label, value, href }: { label: string; value: string; href?: string }) {
  return (
    <div className="flex justify-between py-2.5">
      <span className="text-[#8A8D93]">{label}</span>
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className="text-sky-400 hover:underline">{value} ↗</a>
      ) : (
        <span>{value}</span>
      )}
    </div>
  );
}
