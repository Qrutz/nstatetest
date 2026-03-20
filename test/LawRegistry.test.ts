import { expect } from "chai";
import { network } from "hardhat";
import type { NetworkConnection } from "hardhat/types/network";

const { ethers, networkHelpers } = await network.connect();

// ── Fixture ─────────────────────────────────────────────────────────────────
// For unit tests we set owner = deployer so we can call enact/repeal directly
// without needing the full Timelock flow.

async function deployLawRegistryFixture(connection: NetworkConnection<"l1">) {
  const { ethers } = connection;
  const [owner, nonOwner] = await ethers.getSigners();

  const LawRegistry = await ethers.getContractFactory("LawRegistry");
  const registry = await LawRegistry.deploy(owner.address);
  await registry.waitForDeployment();

  return { registry, owner, nonOwner };
}

const SAMPLE_TITLE = "Founding Charter";
const SAMPLE_HASH = ethers.keccak256(ethers.toUtf8Bytes("founding charter content"));
const SAMPLE_CID = "QmSampleIpfsCidHash123456789";
const SAMPLE_PROPOSAL_ID = 42n;

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("LawRegistry", function () {

  // ── Deployment ────────────────────────────────────────────────────────────
  describe("Deployment", function () {
    it("sets the correct owner", async function () {
      const { registry, owner } = await networkHelpers.loadFixture(deployLawRegistryFixture);
      expect(await registry.owner()).to.equal(owner.address);
    });

    it("starts with lawCount = 0", async function () {
      const { registry } = await networkHelpers.loadFixture(deployLawRegistryFixture);
      expect(await registry.lawCount()).to.equal(0n);
    });
  });

  // ── enact ─────────────────────────────────────────────────────────────────
  describe("enact()", function () {
    it("owner can enact a law and it is stored correctly", async function () {
      const { registry, owner } = await networkHelpers.loadFixture(deployLawRegistryFixture);

      await registry
        .connect(owner)
        .enact(SAMPLE_TITLE, SAMPLE_HASH, SAMPLE_CID, SAMPLE_PROPOSAL_ID);

      expect(await registry.lawCount()).to.equal(1n);

      const law = await registry.getLaw(1n);
      expect(law.id).to.equal(1n);
      expect(law.title).to.equal(SAMPLE_TITLE);
      expect(law.contentHash).to.equal(SAMPLE_HASH);
      expect(law.ipfsCID).to.equal(SAMPLE_CID);
      expect(law.proposalId).to.equal(SAMPLE_PROPOSAL_ID);
      expect(law.active).to.equal(true);
      expect(law.passedAt).to.be.gt(0n);
    });

    it("emits LawEnacted event", async function () {
      const { registry, owner } = await networkHelpers.loadFixture(deployLawRegistryFixture);

      await expect(
        registry.connect(owner).enact(SAMPLE_TITLE, SAMPLE_HASH, SAMPLE_CID, SAMPLE_PROPOSAL_ID)
      )
        .to.emit(registry, "LawEnacted")
        .withArgs(1n, SAMPLE_TITLE, SAMPLE_HASH, SAMPLE_CID, SAMPLE_PROPOSAL_ID);
    });

    it("increments lawCount for each new law", async function () {
      const { registry, owner } = await networkHelpers.loadFixture(deployLawRegistryFixture);

      await registry.connect(owner).enact("Law A", SAMPLE_HASH, "cid1", 1n);
      await registry.connect(owner).enact("Law B", SAMPLE_HASH, "cid2", 2n);
      await registry.connect(owner).enact("Law C", SAMPLE_HASH, "cid3", 3n);

      expect(await registry.lawCount()).to.equal(3n);
    });

    it("non-owner cannot enact a law", async function () {
      const { registry, nonOwner } = await networkHelpers.loadFixture(deployLawRegistryFixture);

      await expect(
        registry
          .connect(nonOwner)
          .enact(SAMPLE_TITLE, SAMPLE_HASH, SAMPLE_CID, SAMPLE_PROPOSAL_ID)
      ).to.be.revertedWithCustomError(registry, "OwnableUnauthorizedAccount");
    });
  });

  // ── repeal ────────────────────────────────────────────────────────────────
  describe("repeal()", function () {
    async function withOneLaw(connection: NetworkConnection<"l1">) {
      const base = await deployLawRegistryFixture(connection);
      await base.registry
        .connect(base.owner)
        .enact(SAMPLE_TITLE, SAMPLE_HASH, SAMPLE_CID, SAMPLE_PROPOSAL_ID);
      return base;
    }

    it("owner can repeal an active law", async function () {
      const { registry, owner } = await networkHelpers.loadFixture(withOneLaw);

      await expect(registry.connect(owner).repeal(1n))
        .to.emit(registry, "LawRepealed")
        .withArgs(1n);

      const law = await registry.getLaw(1n);
      expect(law.active).to.equal(false);
    });

    it("cannot repeal a law that is already repealed", async function () {
      const { registry, owner } = await networkHelpers.loadFixture(withOneLaw);
      await registry.connect(owner).repeal(1n);

      await expect(registry.connect(owner).repeal(1n)).to.be.revertedWith(
        "LawRegistry: law already repealed"
      );
    });

    it("cannot repeal a non-existent law", async function () {
      const { registry, owner } = await networkHelpers.loadFixture(withOneLaw);

      await expect(registry.connect(owner).repeal(999n)).to.be.revertedWith(
        "LawRegistry: law does not exist"
      );
    });

    it("non-owner cannot repeal", async function () {
      const { registry, nonOwner } = await networkHelpers.loadFixture(withOneLaw);

      await expect(registry.connect(nonOwner).repeal(1n)).to.be.revertedWithCustomError(
        registry,
        "OwnableUnauthorizedAccount"
      );
    });
  });

  // ── getLaw ────────────────────────────────────────────────────────────────
  describe("getLaw()", function () {
    it("returns the correct law data", async function () {
      const { registry, owner } = await networkHelpers.loadFixture(deployLawRegistryFixture);
      await registry.connect(owner).enact(SAMPLE_TITLE, SAMPLE_HASH, SAMPLE_CID, SAMPLE_PROPOSAL_ID);

      const law = await registry.getLaw(1n);
      expect(law.id).to.equal(1n);
      expect(law.title).to.equal(SAMPLE_TITLE);
      expect(law.contentHash).to.equal(SAMPLE_HASH);
      expect(law.ipfsCID).to.equal(SAMPLE_CID);
      expect(law.proposalId).to.equal(SAMPLE_PROPOSAL_ID);
      expect(law.active).to.equal(true);
    });

    it("reverts for law ID 0", async function () {
      const { registry } = await networkHelpers.loadFixture(deployLawRegistryFixture);
      await expect(registry.getLaw(0n)).to.be.revertedWith("LawRegistry: law does not exist");
    });

    it("reverts for a law ID beyond lawCount", async function () {
      const { registry } = await networkHelpers.loadFixture(deployLawRegistryFixture);
      await expect(registry.getLaw(999n)).to.be.revertedWith("LawRegistry: law does not exist");
    });
  });
});
