import { network } from "hardhat";

/**
 * Mint citizenship NFTs to all founder addresses.
 *
 * Usage:
 *   CITIZENSHIP_ADDRESS=0x... FOUNDER_ADDRESSES=0xaaa,0xbbb \
 *     npx hardhat run scripts/mintFounders.ts --network localhost
 *
 * If CITIZENSHIP_ADDRESS is not set the script will exit with an error.
 * If FOUNDER_ADDRESSES is not set it falls back to the TEST_FOUNDERS list below.
 */

const TEST_FOUNDERS = [
  "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
  "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
  "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
];

const { ethers } = await network.connect();

const [deployer] = await ethers.getSigners();
console.log("Minting from account:", deployer.address);

const citizenshipAddress = process.env.CITIZENSHIP_ADDRESS;
if (!citizenshipAddress) {
  console.error("Error: CITIZENSHIP_ADDRESS env var not set");
  process.exit(1);
}

const rawAddresses = process.env.FOUNDER_ADDRESSES;
const founderAddresses: string[] = rawAddresses
  ? rawAddresses.split(",").map((a) => a.trim()).filter(Boolean)
  : TEST_FOUNDERS;

console.log(`CitizenshipNFT: ${citizenshipAddress}`);
console.log(`Founders (${founderAddresses.length}):`, founderAddresses);

const citizenship = await ethers.getContractAt("CitizenshipNFT", citizenshipAddress);

for (const addr of founderAddresses) {
  try {
    const already = await citizenship.isCitizen(addr);
    if (already) {
      console.log(`  SKIP  ${addr} — already a citizen`);
      continue;
    }
    const tx = await citizenship.mint(addr);
    const receipt = await tx.wait();
    console.log(
      `  MINT  ${addr} — tx ${receipt?.hash ?? "unknown"} (block ${receipt?.blockNumber})`
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`  ERROR ${addr} — ${message}`);
  }
}

console.log("\nDone minting founders.");
