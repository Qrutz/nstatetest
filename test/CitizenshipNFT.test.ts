import { expect } from "chai";
import { network } from "hardhat";
import type { NetworkConnection } from "hardhat/types/network";

const { ethers, networkHelpers } = await network.connect();

// ── Fixture ─────────────────────────────────────────────────────────────────

async function deployCitizenshipFixture(connection: NetworkConnection<"l1">) {
  const { ethers } = connection;
  const [owner, alice, bob, carol] = await ethers.getSigners();

  const CitizenshipNFT = await ethers.getContractFactory("CitizenshipNFT");
  const citizenship = await CitizenshipNFT.deploy(owner.address);
  await citizenship.waitForDeployment();

  return { citizenship, owner, alice, bob, carol };
}

// ── Tests ────────────────────────────────────────────────────────────────────

describe("CitizenshipNFT", function () {

  // ── Deployment ────────────────────────────────────────────────────────────
  describe("Deployment", function () {
    it("should set the correct owner", async function () {
      const { citizenship, owner } = await networkHelpers.loadFixture(deployCitizenshipFixture);
      expect(await citizenship.owner()).to.equal(owner.address);
    });

    it("should have correct name and symbol", async function () {
      const { citizenship } = await networkHelpers.loadFixture(deployCitizenshipFixture);
      expect(await citizenship.name()).to.equal("Network State Citizenship");
      expect(await citizenship.symbol()).to.equal("NSC");
    });
  });

  // ── Minting ───────────────────────────────────────────────────────────────
  describe("mint()", function () {
    it("owner can mint a citizenship NFT", async function () {
      const { citizenship, owner, alice } = await networkHelpers.loadFixture(deployCitizenshipFixture);

      await expect(citizenship.connect(owner).mint(alice.address))
        .to.emit(citizenship, "CitizenshipMinted")
        .withArgs(alice.address, 1n);

      expect(await citizenship.ownerOf(1n)).to.equal(alice.address);
      expect(await citizenship.balanceOf(alice.address)).to.equal(1n);
    });

    it("non-owner cannot mint", async function () {
      const { citizenship, alice, bob } = await networkHelpers.loadFixture(deployCitizenshipFixture);

      await expect(
        citizenship.connect(alice).mint(bob.address)
      ).to.be.revertedWithCustomError(citizenship, "OwnableUnauthorizedAccount");
    });

    it("mints sequential token IDs starting from 1", async function () {
      const { citizenship, owner, alice, bob } = await networkHelpers.loadFixture(deployCitizenshipFixture);

      await citizenship.connect(owner).mint(alice.address);
      await citizenship.connect(owner).mint(bob.address);

      expect(await citizenship.tokenIdOf(alice.address)).to.equal(1n);
      expect(await citizenship.tokenIdOf(bob.address)).to.equal(2n);
    });

    it("cannot mint twice to the same address", async function () {
      const { citizenship, owner, alice } = await networkHelpers.loadFixture(deployCitizenshipFixture);
      await citizenship.connect(owner).mint(alice.address);

      await expect(
        citizenship.connect(owner).mint(alice.address)
      ).to.be.revertedWith("CitizenshipNFT: already a citizen");
    });
  });

  // ── isCitizen ─────────────────────────────────────────────────────────────
  describe("isCitizen()", function () {
    it("returns false before minting", async function () {
      const { citizenship, alice } = await networkHelpers.loadFixture(deployCitizenshipFixture);
      expect(await citizenship.isCitizen(alice.address)).to.equal(false);
    });

    it("returns true after minting", async function () {
      const { citizenship, owner, alice } = await networkHelpers.loadFixture(deployCitizenshipFixture);
      await citizenship.connect(owner).mint(alice.address);
      expect(await citizenship.isCitizen(alice.address)).to.equal(true);
    });

    it("returns false after burning", async function () {
      const { citizenship, owner, alice } = await networkHelpers.loadFixture(deployCitizenshipFixture);
      await citizenship.connect(owner).mint(alice.address);
      await citizenship.connect(owner).burn(1n);
      expect(await citizenship.isCitizen(alice.address)).to.equal(false);
    });
  });

  // ── tokenIdOf ─────────────────────────────────────────────────────────────
  describe("tokenIdOf()", function () {
    it("returns the correct token ID", async function () {
      const { citizenship, owner, alice } = await networkHelpers.loadFixture(deployCitizenshipFixture);
      await citizenship.connect(owner).mint(alice.address);
      expect(await citizenship.tokenIdOf(alice.address)).to.equal(1n);
    });

    it("reverts if not a citizen", async function () {
      const { citizenship, alice } = await networkHelpers.loadFixture(deployCitizenshipFixture);
      await expect(
        citizenship.tokenIdOf(alice.address)
      ).to.be.revertedWith("CitizenshipNFT: not a citizen");
    });
  });

  // ── Burning ───────────────────────────────────────────────────────────────
  describe("burn()", function () {
    it("owner can burn a citizenship NFT", async function () {
      const { citizenship, owner, alice } = await networkHelpers.loadFixture(deployCitizenshipFixture);
      await citizenship.connect(owner).mint(alice.address);

      await expect(citizenship.connect(owner).burn(1n))
        .to.emit(citizenship, "CitizenshipBurned")
        .withArgs(alice.address, 1n);

      expect(await citizenship.balanceOf(alice.address)).to.equal(0n);
      await expect(citizenship.ownerOf(1n)).to.be.revertedWithCustomError(
        citizenship,
        "ERC721NonexistentToken"
      );
    });

    it("non-owner cannot burn", async function () {
      const { citizenship, owner, alice } = await networkHelpers.loadFixture(deployCitizenshipFixture);
      await citizenship.connect(owner).mint(alice.address);

      await expect(
        citizenship.connect(alice).burn(1n)
      ).to.be.revertedWithCustomError(citizenship, "OwnableUnauthorizedAccount");
    });

    it("burn removes citizenship status", async function () {
      const { citizenship, owner, alice } = await networkHelpers.loadFixture(deployCitizenshipFixture);
      await citizenship.connect(owner).mint(alice.address);
      await citizenship.connect(owner).burn(1n);

      expect(await citizenship.isCitizen(alice.address)).to.equal(false);
    });

    it("reverts when burning non-existent token", async function () {
      const { citizenship, owner } = await networkHelpers.loadFixture(deployCitizenshipFixture);
      await expect(
        citizenship.connect(owner).burn(999n)
      ).to.be.revertedWithCustomError(citizenship, "ERC721NonexistentToken");
    });
  });

  // ── Soulbound (transfer blocking) ────────────────────────────────────────
  describe("Soulbound transfers", function () {
    it("transferFrom reverts", async function () {
      const { citizenship, owner, alice, bob } = await networkHelpers.loadFixture(deployCitizenshipFixture);
      await citizenship.connect(owner).mint(alice.address);

      await expect(
        citizenship.connect(alice).transferFrom(alice.address, bob.address, 1n)
      ).to.be.revertedWith("CitizenshipNFT: soulbound token cannot be transferred");
    });

    it("safeTransferFrom reverts", async function () {
      const { citizenship, owner, alice, bob } = await networkHelpers.loadFixture(deployCitizenshipFixture);
      await citizenship.connect(owner).mint(alice.address);

      await expect(
        citizenship
          .connect(alice)
          ["safeTransferFrom(address,address,uint256)"](alice.address, bob.address, 1n)
      ).to.be.revertedWith("CitizenshipNFT: soulbound token cannot be transferred");
    });
  });

  // ── Voting power ─────────────────────────────────────────────────────────
  describe("Voting power (ERC721Votes)", function () {
    it("minting grants voting power after self-delegation", async function () {
      const { citizenship, owner, alice } = await networkHelpers.loadFixture(deployCitizenshipFixture);
      await citizenship.connect(owner).mint(alice.address);

      // Votes are not active until delegated
      expect(await citizenship.getVotes(alice.address)).to.equal(0n);

      // Self-delegate
      await citizenship.connect(alice).delegate(alice.address);
      expect(await citizenship.getVotes(alice.address)).to.equal(1n);
    });
  });
});
