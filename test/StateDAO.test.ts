import { expect } from "chai";
import { network } from "hardhat";
import type { NetworkConnection } from "hardhat/types/network";

const { ethers, networkHelpers } = await network.connect();

// ────────────────────────────────────────────────────────────────────────────
// Fixtures
// ────────────────────────────────────────────────────────────────────────────

/// Deploys the full system without minting any founders.
async function deployFullSystem(connection: NetworkConnection<"l1">) {
  const { ethers } = connection;
  const [deployer, founder1, founder2, founder3, newCitizen, nobody] =
    await ethers.getSigners();

  // 1. CitizenshipNFT
  const CitizenshipNFT = await ethers.getContractFactory("CitizenshipNFT");
  const citizenship = await CitizenshipNFT.deploy(deployer.address);
  await citizenship.waitForDeployment();

  // 2. TimelockController (short delay for tests)
  const TimelockController = await ethers.getContractFactory("TestTimelock");
  const timelock = await TimelockController.deploy(
    2n, // minDelay = 2 seconds
    [],
    [],
    deployer.address
  );
  await timelock.waitForDeployment();
  const timelockAddress = await timelock.getAddress();

  // 3. StateDAO
  const StateDAO = await ethers.getContractFactory("StateDAO");
  const dao = await StateDAO.deploy(await citizenship.getAddress(), timelockAddress);
  await dao.waitForDeployment();
  const daoAddress = await dao.getAddress();

  // 4. LawRegistry
  const LawRegistry = await ethers.getContractFactory("LawRegistry");
  const lawRegistry = await LawRegistry.deploy(timelockAddress);
  await lawRegistry.waitForDeployment();

  // 5-8. Role setup
  const PROPOSER_ROLE = await timelock.PROPOSER_ROLE();
  const EXECUTOR_ROLE = await timelock.EXECUTOR_ROLE();
  const DEFAULT_ADMIN_ROLE = await timelock.DEFAULT_ADMIN_ROLE();

  await timelock.grantRole(PROPOSER_ROLE, daoAddress);
  await timelock.grantRole(EXECUTOR_ROLE, ethers.ZeroAddress);
  await timelock.revokeRole(DEFAULT_ADMIN_ROLE, deployer.address);
  await citizenship.transferOwnership(timelockAddress);

  return {
    citizenship,
    timelock,
    dao,
    lawRegistry,
    deployer,
    founder1,
    founder2,
    founder3,
    newCitizen,
    nobody,
    timelockAddress,
    daoAddress,
  };
}

/// Deploys the full system AND mints founders (citizenship minted before ownership transfer).
async function deployWithFounders(connection: NetworkConnection<"l1">) {
  const { ethers } = connection;
  const [deployer, founder1, founder2, founder3, newCitizen, nobody] =
    await ethers.getSigners();

  // 1. CitizenshipNFT
  const CitizenshipNFT = await ethers.getContractFactory("CitizenshipNFT");
  const citizenship = await CitizenshipNFT.deploy(deployer.address);
  await citizenship.waitForDeployment();

  // Mint founders before ownership transfer
  await citizenship.mint(founder1.address);
  await citizenship.mint(founder2.address);
  await citizenship.mint(founder3.address);

  // Self-delegate so votes are active
  await citizenship.connect(founder1).delegate(founder1.address);
  await citizenship.connect(founder2).delegate(founder2.address);
  await citizenship.connect(founder3).delegate(founder3.address);

  // 2. TimelockController (short delay for tests)
  const TimelockController = await ethers.getContractFactory("TestTimelock");
  const timelock = await TimelockController.deploy(
    1n, // minDelay = 1 second
    [],
    [],
    deployer.address
  );
  await timelock.waitForDeployment();
  const timelockAddress = await timelock.getAddress();

  // 3. StateDAO
  const StateDAO = await ethers.getContractFactory("StateDAO");
  const dao = await StateDAO.deploy(await citizenship.getAddress(), timelockAddress);
  await dao.waitForDeployment();
  const daoAddress = await dao.getAddress();

  // 4. LawRegistry
  const LawRegistry = await ethers.getContractFactory("LawRegistry");
  const lawRegistry = await LawRegistry.deploy(timelockAddress);
  await lawRegistry.waitForDeployment();

  // 5-8. Role setup
  const PROPOSER_ROLE = await timelock.PROPOSER_ROLE();
  const EXECUTOR_ROLE = await timelock.EXECUTOR_ROLE();
  const DEFAULT_ADMIN_ROLE = await timelock.DEFAULT_ADMIN_ROLE();

  await timelock.grantRole(PROPOSER_ROLE, daoAddress);
  await timelock.grantRole(EXECUTOR_ROLE, ethers.ZeroAddress);
  await timelock.revokeRole(DEFAULT_ADMIN_ROLE, deployer.address);
  await citizenship.transferOwnership(timelockAddress);

  return {
    citizenship,
    timelock,
    dao,
    lawRegistry,
    deployer,
    founder1,
    founder2,
    founder3,
    newCitizen,
    nobody,
    timelockAddress,
    daoAddress,
  };
}

// ── Helper to extract proposalId from a propose tx ───────────────────────────

async function getProposalId(dao: any, tx: any): Promise<bigint> {
  const receipt = await tx.wait();
  for (const log of receipt.logs) {
    try {
      const parsed = dao.interface.parseLog({
        topics: log.topics,
        data: log.data,
      });
      if (parsed?.name === "ProposalCreated") {
        return parsed.args[0] as bigint;
      }
    } catch {}
  }
  throw new Error("ProposalCreated event not found");
}

// ────────────────────────────────────────────────────────────────────────────
// Tests
// ────────────────────────────────────────────────────────────────────────────

describe("StateDAO", function () {

  // ── Governance parameters ─────────────────────────────────────────────────
  describe("Governance parameters", function () {
    it("has correct voting delay (1 block)", async function () {
      const { dao } = await networkHelpers.loadFixture(deployFullSystem);
      expect(await dao.votingDelay()).to.equal(1n);
    });

    it("has correct voting period (~1 week in blocks)", async function () {
      const { dao } = await networkHelpers.loadFixture(deployFullSystem);
      expect(await dao.votingPeriod()).to.equal(45818n);
    });

    it("has correct proposal threshold (1 vote)", async function () {
      const { dao } = await networkHelpers.loadFixture(deployFullSystem);
      expect(await dao.proposalThreshold()).to.equal(1n);
    });

    it("has correct quorum fraction (20%)", async function () {
      const { dao } = await networkHelpers.loadFixture(deployFullSystem);
      expect(await dao.quorumNumerator()).to.equal(20n);
    });
  });

  // ── Proposing ─────────────────────────────────────────────────────────────
  describe("Proposing", function () {
    it("citizen can submit a proposal", async function () {
      const { dao, citizenship, founder1 } = await networkHelpers.loadFixture(deployWithFounders);

      const calldata = citizenship.interface.encodeFunctionData("mint", [
        ethers.Wallet.createRandom().address,
      ]);

      await expect(
        dao
          .connect(founder1)
          .propose(
            [await citizenship.getAddress()],
            [0],
            [calldata],
            "Test proposal"
          )
      ).to.emit(dao, "ProposalCreated");
    });

    it("non-citizen (no votes) cannot submit a proposal", async function () {
      const { dao, citizenship, nobody } = await networkHelpers.loadFixture(deployWithFounders);

      const calldata = citizenship.interface.encodeFunctionData("mint", [
        ethers.Wallet.createRandom().address,
      ]);

      await expect(
        dao
          .connect(nobody)
          .propose(
            [await citizenship.getAddress()],
            [0],
            [calldata],
            "Unauthorized proposal"
          )
      ).to.be.revertedWithCustomError(dao, "GovernorInsufficientProposerVotes");
    });
  });

  // ── Full governance flow ──────────────────────────────────────────────────
  describe("Full governance flow (propose → vote → queue → execute)", function () {
    it("successfully mints a new citizen through DAO governance", async function () {
      const {
        dao,
        citizenship,
        timelock,
        founder1,
        founder2,
        founder3,
        newCitizen,
      } = await networkHelpers.loadFixture(deployWithFounders);

      const citizenshipAddress = await citizenship.getAddress();

      // Build the proposal: mint citizenship to newCitizen
      const mintCalldata = citizenship.interface.encodeFunctionData("mint", [
        newCitizen.address,
      ]);
      const description = "Grant citizenship to newCitizen";
      const descriptionHash = ethers.id(description);

      // ── 1. Submit proposal ───────────────────────────────────────────────
      const proposeTx = await dao
        .connect(founder1)
        .propose([citizenshipAddress], [0n], [mintCalldata], description);

      const proposalId = await getProposalId(dao, proposeTx);

      // ── 2. Mine past voting delay (1 block) ──────────────────────────────
      await networkHelpers.mine(2);

      // ── 3. Vote (all 3 founders vote For) ────────────────────────────────
      // VoteType: 0=Against, 1=For, 2=Abstain
      await dao.connect(founder1).castVote(proposalId, 1);
      await dao.connect(founder2).castVote(proposalId, 1);
      await dao.connect(founder3).castVote(proposalId, 1);

      // ── 4. Mine past voting period ────────────────────────────────────────
      await networkHelpers.mine(45820);

      // Proposal should be Succeeded (4)
      expect(await dao.state(proposalId)).to.equal(4);

      // ── 5. Queue in timelock ─────────────────────────────────────────────
      await dao.queue(
        [citizenshipAddress],
        [0n],
        [mintCalldata],
        descriptionHash
      );

      // Proposal should be Queued (5)
      expect(await dao.state(proposalId)).to.equal(5);

      // ── 6. Wait for timelock delay ────────────────────────────────────────
      await networkHelpers.time.increase(2); // exceed 1-second minDelay

      // ── 7. Execute ────────────────────────────────────────────────────────
      await dao.execute(
        [citizenshipAddress],
        [0n],
        [mintCalldata],
        descriptionHash
      );

      // Proposal should be Executed (7)
      expect(await dao.state(proposalId)).to.equal(7);

      // newCitizen should now be a citizen
      expect(await citizenship.isCitizen(newCitizen.address)).to.equal(true);
    });

    it("proposal succeeds with quorum met (1 of 3 votes = 33% > 20% quorum)", async function () {
      const { dao, citizenship, founder1, newCitizen } =
        await networkHelpers.loadFixture(deployWithFounders);

      const citizenshipAddress = await citizenship.getAddress();
      const mintCalldata = citizenship.interface.encodeFunctionData("mint", [
        newCitizen.address,
      ]);
      const description = "Quorum test proposal";

      const proposeTx = await dao
        .connect(founder1)
        .propose([citizenshipAddress], [0n], [mintCalldata], description);

      const proposalId = await getProposalId(dao, proposeTx);

      await networkHelpers.mine(2);
      await dao.connect(founder1).castVote(proposalId, 1); // 1/3 votes = 33% > 20% quorum

      await networkHelpers.mine(45820);

      // Quorum met → Succeeded (4)
      expect(await dao.state(proposalId)).to.equal(4);
    });
  });

  // ── Voting delay/period enforcement ──────────────────────────────────────
  describe("Voting delay and period enforcement", function () {
    it("cannot vote before voting delay has passed", async function () {
      const { dao, citizenship, founder1, newCitizen } =
        await networkHelpers.loadFixture(deployWithFounders);

      const citizenshipAddress = await citizenship.getAddress();
      const mintCalldata = citizenship.interface.encodeFunctionData("mint", [
        newCitizen.address,
      ]);

      const proposeTx = await dao
        .connect(founder1)
        .propose([citizenshipAddress], [0n], [mintCalldata], "Delay test");

      const proposalId = await getProposalId(dao, proposeTx);

      // Do NOT mine extra blocks — voting delay has not passed
      await expect(
        dao.connect(founder1).castVote(proposalId, 1)
      ).to.be.revertedWithCustomError(dao, "GovernorUnexpectedProposalState");
    });

    it("proposal is Defeated if voting period ends with no votes", async function () {
      const { dao, citizenship, founder1, newCitizen } =
        await networkHelpers.loadFixture(deployWithFounders);

      const citizenshipAddress = await citizenship.getAddress();
      const mintCalldata = citizenship.interface.encodeFunctionData("mint", [
        newCitizen.address,
      ]);

      const proposeTx = await dao
        .connect(founder1)
        .propose([citizenshipAddress], [0n], [mintCalldata], "No-vote proposal");

      const proposalId = await getProposalId(dao, proposeTx);

      // Nobody votes; mine past the entire voting period
      await networkHelpers.mine(45820);

      // 0 votes → quorum not met → Defeated (3)
      expect(await dao.state(proposalId)).to.equal(3);
    });
  });
});
