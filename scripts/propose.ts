import { network } from "hardhat";

/**
 * Submit a proposal to the StateDAO.
 *
 * Example: propose minting a new citizen.
 *
 * Usage:
 *   DAO_ADDRESS=0x... CITIZENSHIP_ADDRESS=0x... NEW_CITIZEN=0x... \
 *     npx hardhat run scripts/propose.ts --network localhost
 */

const { ethers } = await network.connect();

const [proposer] = await ethers.getSigners();
console.log("Proposing from account:", proposer.address);

const daoAddress = process.env.DAO_ADDRESS;
const citizenshipAddress = process.env.CITIZENSHIP_ADDRESS;
const newCitizenAddress = process.env.NEW_CITIZEN;

if (!daoAddress || !citizenshipAddress || !newCitizenAddress) {
  console.error("Error: please set DAO_ADDRESS, CITIZENSHIP_ADDRESS, and NEW_CITIZEN env vars");
  process.exit(1);
}

const dao = await ethers.getContractAt("StateDAO", daoAddress);
const citizenship = await ethers.getContractAt("CitizenshipNFT", citizenshipAddress);

// Check proposer has voting power
const votes = await citizenship.getVotes(proposer.address);
console.log(`Proposer voting power: ${votes}`);
if (votes === 0n) {
  console.error("Error: proposer has no voting power. Delegate your votes first.");
  process.exit(1);
}

// Build the proposal calldata: mint(address newCitizenAddress)
const mintCalldata = citizenship.interface.encodeFunctionData("mint", [newCitizenAddress]);

const description = `Proposal: Grant citizenship to ${newCitizenAddress}`;
const descriptionHash = ethers.id(description);

console.log("\nSubmitting proposal...");
console.log("  Target  :", citizenshipAddress);
console.log("  Calldata:", mintCalldata);
console.log("  Description:", description);

const tx = await dao.propose(
  [citizenshipAddress],
  [0n],
  [mintCalldata],
  description
);

const receipt = await tx.wait();
console.log(`\nProposal submitted! tx: ${receipt?.hash}`);

// Extract proposalId from ProposalCreated event
const iface = dao.interface;
let proposalId: bigint | undefined;
for (const log of receipt?.logs ?? []) {
  try {
    const parsed = iface.parseLog({ topics: log.topics as string[], data: log.data });
    if (parsed?.name === "ProposalCreated") {
      proposalId = parsed.args[0] as bigint;
      break;
    }
  } catch {
    // not this event
  }
}

if (proposalId !== undefined) {
  console.log("Proposal ID:", proposalId.toString());
  console.log("Description hash (for queue/execute):", descriptionHash);

  const votingDelay = await dao.votingDelay();
  const votingPeriod = await dao.votingPeriod();
  const currentBlock = await ethers.provider.getBlockNumber();
  console.log(`\nCurrent block  : ${currentBlock}`);
  console.log(`Voting starts  : block ${currentBlock + Number(votingDelay)}`);
  console.log(`Voting ends    : block ${currentBlock + Number(votingDelay) + Number(votingPeriod)}`);
}
