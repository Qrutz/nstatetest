/**
 * Full on-chain governance flow to admit a new citizen.
 *
 * Steps:
 *   1. Propose  — founder #0 submits a proposal to mint citizenship to TARGET
 *   2. Delay    — mine 1 block (voting delay)
 *   3. Vote     — all 3 founders vote FOR
 *   4. Wait     — mine 45818 blocks (voting period ends)
 *   5. Queue    — queue the proposal in the 48h timelock
 *   6. Wait     — fast-forward 48 hours
 *   7. Execute  — execute the proposal → CitizenshipNFT.mint(TARGET) fires
 */

import { network } from "hardhat";

const TARGET = "0x3F660eE5eC3ACccdbF5bca251dC851AEC202BcF3";

const CITIZENSHIP = "0x959922bE3CAee4b8Cd9a407cc3ac1C251C2007B1";
const DAO         = "0x68B1D87F95878fE05B998F19b66F4baba5De1aed";

const { ethers } = await network.connect();

const [founder0, founder1, founder2] = await ethers.getSigners();

const citizenship = await ethers.getContractAt("CitizenshipNFT", CITIZENSHIP);
const dao         = await ethers.getContractAt("StateDAO", DAO);

// ── helpers ──────────────────────────────────────────────────────────────────

async function mineBlocks(n: number) {
  await ethers.provider.send("hardhat_mine", [
    "0x" + n.toString(16),
    "0x0", // 0-second interval (instant)
  ]);
}

async function increaseTime(seconds: number) {
  await ethers.provider.send("evm_increaseTime", [seconds]);
  await ethers.provider.send("evm_mine", []);
}

async function blockNumber() {
  return (await ethers.provider.getBlock("latest"))!.number;
}

function describeProposalState(state: bigint): string {
  const states = ["Pending","Active","Canceled","Defeated","Succeeded","Queued","Expired","Executed"];
  return states[Number(state)] ?? "Unknown";
}

// ── 0. DELEGATE VOTES ────────────────────────────────────────────────────────

console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
console.log("STEP 0 — Founders delegate voting power to themselves");
console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

for (const [i, founder] of [founder0, founder1, founder2].entries()) {
  const tx = await citizenship.connect(founder).delegate(founder.address);
  await tx.wait();
  const votes = await citizenship.getVotes(founder.address);
  console.log(`  Founder #${i} ${founder.address} → votes: ${votes}`);
}

// ── 1. PROPOSE ───────────────────────────────────────────────────────────────

console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
console.log("STEP 1 — Submitting proposal");
console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

const mintCalldata = citizenship.interface.encodeFunctionData("mint", [TARGET]);
const description  = `Admit citizen: ${TARGET}`;

const proposeTx = await dao.connect(founder0).propose(
  [CITIZENSHIP],
  [0n],
  [mintCalldata],
  description,
);
const proposeReceipt = await proposeTx.wait();
const proposalId = (proposeReceipt?.logs
  .map((l: any) => { try { return dao.interface.parseLog(l) } catch { return null } })
  .find((e: any) => e?.name === "ProposalCreated") as any)?.args?.proposalId as bigint;

console.log(`  Proposer  : ${founder0.address}`);
console.log(`  Target    : ${TARGET}`);
console.log(`  Calldata  : mint(${TARGET})`);
console.log(`  Proposal  : ${proposalId}`);
console.log(`  Tx hash   : ${proposeReceipt?.hash}`);
console.log(`  Block     : ${proposeReceipt?.blockNumber}`);

// ── 2. VOTING DELAY ──────────────────────────────────────────────────────────

console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
console.log("STEP 2 — Mining 1 block (voting delay)");
console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

await mineBlocks(1);
const stateAfterDelay = await dao.state(proposalId);
console.log(`  Block     : ${await blockNumber()}`);
console.log(`  State     : ${describeProposalState(stateAfterDelay)} ✓`);

// ── 3. VOTE ──────────────────────────────────────────────────────────────────

console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
console.log("STEP 3 — 3 founders casting votes FOR");
console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

// VoteType: 0=Against, 1=For, 2=Abstain
for (const [i, founder] of [founder0, founder1, founder2].entries()) {
  const voteTx = await dao.connect(founder).castVote(proposalId, 1);
  const voteReceipt = await voteTx.wait();
  console.log(`  Founder #${i} ${founder.address}`);
  console.log(`    Vote    : FOR`);
  console.log(`    Tx hash : ${voteReceipt?.hash}`);
  console.log(`    Block   : ${voteReceipt?.blockNumber}`);
}

const votes = await dao.proposalVotes(proposalId);
console.log(`\n  Tally: ${votes.forVotes} for / ${votes.againstVotes} against / ${votes.abstainVotes} abstain`);

// ── 4. VOTING PERIOD ENDS ────────────────────────────────────────────────────

console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
console.log("STEP 4 — Mining 45818 blocks (simulating 1 week of voting)");
console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

await mineBlocks(45818);
const stateAfterVoting = await dao.state(proposalId);
console.log(`  Block     : ${await blockNumber()}`);
console.log(`  State     : ${describeProposalState(stateAfterVoting)} ✓`);

// ── 5. QUEUE ─────────────────────────────────────────────────────────────────

console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
console.log("STEP 5 — Queueing proposal in the 48h timelock");
console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

const descHash = ethers.id(description);
const queueTx = await dao.connect(founder0).queue(
  [CITIZENSHIP], [0n], [mintCalldata], descHash
);
const queueReceipt = await queueTx.wait();
const stateAfterQueue = await dao.state(proposalId);
console.log(`  Tx hash   : ${queueReceipt?.hash}`);
console.log(`  Block     : ${queueReceipt?.blockNumber}`);
console.log(`  State     : ${describeProposalState(stateAfterQueue)} ✓`);
console.log(`  Timelock  : 48 hours remaining`);

// ── 6. TIMELOCK WAIT ─────────────────────────────────────────────────────────

console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
console.log("STEP 6 — Fast-forwarding 48 hours (timelock delay)");
console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

await increaseTime(48 * 60 * 60 + 1); // 48h + 1s
console.log(`  Time advanced: 48 hours`);
console.log(`  Block     : ${await blockNumber()}`);

// ── 7. EXECUTE ───────────────────────────────────────────────────────────────

console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
console.log("STEP 7 — Executing proposal → CitizenshipNFT.mint fires");
console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

const executeTx = await dao.connect(founder0).execute(
  [CITIZENSHIP], [0n], [mintCalldata], descHash
);
const executeReceipt = await executeTx.wait();
const finalState = await dao.state(proposalId);

// Find the Transfer event (mint) from CitizenshipNFT
const transferLog = executeReceipt?.logs.find((l: any) => {
  try {
    const parsed = citizenship.interface.parseLog(l);
    return parsed?.name === "Transfer";
  } catch { return false; }
});
const transferEvent = transferLog ? citizenship.interface.parseLog(transferLog) : null;

console.log(`  Tx hash   : ${executeReceipt?.hash}`);
console.log(`  Block     : ${executeReceipt?.blockNumber}`);
console.log(`  State     : ${describeProposalState(finalState)} ✓`);
if (transferEvent) {
  console.log(`  NFT minted: token #${transferEvent.args.tokenId} → ${transferEvent.args.to}`);
}

// ── VERIFY ───────────────────────────────────────────────────────────────────

const isCitizen = await citizenship.isCitizen(TARGET);
const tokenId   = isCitizen ? await citizenship.tokenIdOf(TARGET) : null;

console.log("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
console.log("RESULT");
console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
console.log(`  Address   : ${TARGET}`);
console.log(`  Citizen?  : ${isCitizen}`);
console.log(`  Token ID  : ${tokenId}`);
console.log("\n  → Open http://localhost:5173/citizens to see it in the portal");
