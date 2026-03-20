import { network } from "hardhat";

const { ethers } = await network.connect();

const [deployer] = await ethers.getSigners();
console.log("Deploying with account:", deployer.address);
console.log(
  "Account balance:",
  ethers.formatEther(await ethers.provider.getBalance(deployer.address)),
  "ETH"
);

// ── 1. Deploy CitizenshipNFT ─────────────────────────────────────────────
console.log("\n[1/9] Deploying CitizenshipNFT...");
const CitizenshipNFT = await ethers.getContractFactory("CitizenshipNFT");
const citizenship = await CitizenshipNFT.deploy(deployer.address);
await citizenship.waitForDeployment();
const citizenshipAddress = await citizenship.getAddress();
console.log("CitizenshipNFT deployed to:", citizenshipAddress);

// ── 2. Deploy TimelockController ────────────────────────────────────────
console.log("\n[2/9] Deploying TimelockController...");
const TimelockController = await ethers.getContractFactory("TestTimelock");
const minDelay = 172800n; // 48 hours in seconds
const timelock = await TimelockController.deploy(
  minDelay,
  [],           // proposers (will be granted to DAO later)
  [],           // executors (will be granted to address(0) later)
  deployer.address // admin — will be revoked after setup
);
await timelock.waitForDeployment();
const timelockAddress = await timelock.getAddress();
console.log("TimelockController deployed to:", timelockAddress);

// ── 3. Deploy StateDAO ──────────────────────────────────────────────────
console.log("\n[3/9] Deploying StateDAO...");
const StateDAO = await ethers.getContractFactory("StateDAO");
const dao = await StateDAO.deploy(citizenshipAddress, timelockAddress);
await dao.waitForDeployment();
const daoAddress = await dao.getAddress();
console.log("StateDAO deployed to:", daoAddress);

// ── 4. Deploy LawRegistry ───────────────────────────────────────────────
console.log("\n[4/9] Deploying LawRegistry...");
const LawRegistry = await ethers.getContractFactory("LawRegistry");
const lawRegistry = await LawRegistry.deploy(timelockAddress);
await lawRegistry.waitForDeployment();
const lawRegistryAddress = await lawRegistry.getAddress();
console.log("LawRegistry deployed to:", lawRegistryAddress);

// ── 5. Grant PROPOSER_ROLE to StateDAO ──────────────────────────────────
console.log("\n[5/9] Granting PROPOSER_ROLE to StateDAO...");
const PROPOSER_ROLE = await timelock.PROPOSER_ROLE();
const tx5 = await timelock.grantRole(PROPOSER_ROLE, daoAddress);
await tx5.wait();
console.log("PROPOSER_ROLE granted to StateDAO");

// ── 6. Grant EXECUTOR_ROLE to address(0) (anyone can execute) ───────────
console.log("\n[6/9] Granting EXECUTOR_ROLE to address(0) (open execution)...");
const EXECUTOR_ROLE = await timelock.EXECUTOR_ROLE();
const tx6 = await timelock.grantRole(EXECUTOR_ROLE, ethers.ZeroAddress);
await tx6.wait();
console.log("EXECUTOR_ROLE granted to address(0)");

// ── 7. Revoke DEFAULT_ADMIN_ROLE from deployer ───────────────────────────
console.log("\n[7/9] Revoking DEFAULT_ADMIN_ROLE from deployer...");
const DEFAULT_ADMIN_ROLE = await timelock.DEFAULT_ADMIN_ROLE();
const tx7 = await timelock.revokeRole(DEFAULT_ADMIN_ROLE, deployer.address);
await tx7.wait();
console.log("DEFAULT_ADMIN_ROLE revoked from deployer");

// ── 8. Mint founding citizens ────────────────────────────────────────────
const FOUNDERS = [
  "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266", // Hardhat account #0
  "0x70997970C51812dc3A010C7d01b50e0d17dc79C8", // Hardhat account #1
  "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC", // Hardhat account #2
];
console.log("\n[8/9] Minting founding citizen NFTs...");
for (const addr of FOUNDERS) {
  const tx = await citizenship.mint(addr);
  await tx.wait();
  console.log(`  MINTED citizen → ${addr}`);
}

// ── 9. Transfer CitizenshipNFT ownership to TimelockController ───────────
console.log("\n[9/9] Transferring CitizenshipNFT ownership to TimelockController...");
const tx8 = await citizenship.transferOwnership(timelockAddress);
await tx8.wait();
console.log("CitizenshipNFT ownership transferred to Timelock");

// ── Summary ──────────────────────────────────────────────────────────────
console.log("\n══════════════════════════════════════════════════════");
console.log("Deployment complete!");
console.log("══════════════════════════════════════════════════════");
console.log("CitizenshipNFT    :", citizenshipAddress);
console.log("TimelockController:", timelockAddress);
console.log("StateDAO          :", daoAddress);
console.log("LawRegistry       :", lawRegistryAddress);
console.log("══════════════════════════════════════════════════════");
