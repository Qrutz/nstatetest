# Micro Network State — Ethereum Blueprint

> A practical implementation guide for deploying a functional network state on Ethereum.
> Designed for a remote island or off-grid community scenario.
> Start with local Hardhat, graduate to Base mainnet.

---

## Architecture Overview

Four layers, each a deployable contract or system:

| Layer | Purpose | Tech |
|-------|---------|------|
| Identity | Citizenship credentials | ERC-721 soulbound NFT |
| Governance | Voting and laws | OpenZeppelin Governor + on-chain registry |
| Treasury | Collective funds | Gnosis Safe multisig |
| Access | Physical + digital gating | NFT ownership checks via local node |

---

## Smart Contracts

### 1. CitizenshipNFT.sol

ERC-721 soulbound token. One per person. Non-transferable.

**Key behaviours:**
- Any wallet can submit a citizenship application
- Existing citizens vote to approve or reject applicants
- On approval, a token is minted to the applicant's address
- Tokens cannot be transferred (soulbound — override `transferFrom` to revert)
- Optional: token URI points to IPFS-hosted profile JSON

**Suggested fields in metadata (stored on IPFS):**
```json
{
  "name": "Citizen #001",
  "joinDate": "2025-01-01",
  "role": "founder",
  "skills": ["engineering", "farming"],
  "votingWeight": 1
}
```

**Implementation note:** Use OpenZeppelin's `ERC721` and override `_beforeTokenTransfer` to block transfers. Keep `_safeMint` callable only by the Governor contract after a successful vote.

---

### 2. StateDAO.sol (Governor)

On-chain governance. 1 citizen = 1 vote.

**Use OpenZeppelin's `Governor` suite:**
- `Governor.sol` — base
- `GovernorVotes.sol` — vote counting from NFT holdings
- `GovernorTimelockControl.sol` — delay between passing and execution

**Voting parameters (adjust to taste):**
```solidity
uint256 public constant VOTING_DELAY = 1;        // 1 block
uint256 public constant VOTING_PERIOD = 45818;   // ~1 week in blocks
uint256 public constant QUORUM = 20;             // 20% of citizens must vote
uint256 public constant PROPOSAL_THRESHOLD = 1;  // 1 citizen can propose
```

**What can be proposed and voted on:**
- Admitting a new citizen (calls `CitizenshipNFT.mint()`)
- Revoking citizenship (calls `CitizenshipNFT.burn()`)
- Spending from the treasury
- Adding/amending a law in the LawRegistry
- Changing governance parameters

---

### 3. LawRegistry.sol

On-chain record of the state's laws. Immutable audit trail.

```solidity
struct Law {
    uint256 id;
    string title;
    bytes32 contentHash;   // keccak256 of full text
    string ipfsCID;        // full text stored on IPFS
    uint256 passedAt;      // block timestamp
    uint256 proposalId;    // links back to Governor vote
    bool active;
}

mapping(uint256 => Law) public laws;
```

**Workflow:** Proposal passes in Governor → Governor calls `LawRegistry.enact()` → law is stored with IPFS CID → full text pinned on local IPFS node.

---

### 4. Treasury (Gnosis Safe)

Use a pre-deployed Gnosis Safe rather than writing a custom treasury.

**Setup:**
- Deploy via safe.global or programmatically
- Owners = 3–5 founding citizens (multisig)
- Threshold = majority (e.g. 3-of-5)
- Governor contract is also an owner with timelock
- Voted disbursements execute automatically via Governor → Safe module

**Receiving funds:**
- Citizenship dues: citizens send ETH/USDC to the Safe address directly
- External donations: same address
- Grants: same

---

## Deployment Order

```
1. Deploy CitizenshipNFT
2. Deploy TimelockController (OpenZeppelin)
3. Deploy StateDAO (pass CitizenshipNFT address + TimelockController)
4. Deploy LawRegistry (pass StateDAO address as admin)
5. Deploy or configure Gnosis Safe (add TimelockController as owner)
6. Mint founding citizen tokens directly (bypass vote for genesis set)
7. Transfer ownership of CitizenshipNFT to TimelockController
```

---

## Recommended Chain

| Option | Use case | Notes |
|--------|---------|-------|
| Hardhat local | Development and testing | Free, instant, no real ETH |
| Base (Coinbase L2) | Live pilot | ~$0.001/tx, ETH-compatible |
| Ethereum mainnet | NOT recommended for MVP | Gas too expensive for frequent voting |

**Base deployment:**
- Same Solidity code, just change RPC URL + chain ID
- Bridge ETH to Base via bridge.base.org
- Blockscout or Basescan for contract verification

---

## Island-Specific Infrastructure

### Local Ethereum Node

Run a Base node or a lightweight Ethereum client on-island so governance works without internet.

```bash
# Option A: op-geth (Base's execution client)
# Option B: lightweight — run a cached state snapshot
# Option C: use Anvil (Hardhat) as a local fork for resilience
anvil --fork-url https://mainnet.base.org --block-time 2
```

A Raspberry Pi 4 (8GB) can run a Base node. Store the chain data on a 1TB SSD.

### NFT-Gated Physical Access

Hardware stack per entry point:
- Raspberry Pi 4 or ESP32-S3
- NFC reader (RC522) or QR scanner
- Relay module → electric lock

**Verification flow:**
```
Citizen taps NFC / shows QR
  → Device reads wallet address from tag
  → Queries local Ethereum node: CitizenshipNFT.balanceOf(address)
  → Balance > 0 → unlock
  → Balance == 0 → deny
```

**Offline fallback:** Cache a signed snapshot of all valid citizen addresses every 6 hours. Verify against local cache if node is unreachable.

### IPFS Setup

Run a local IPFS node for law texts and citizen metadata:
```bash
ipfs init
ipfs daemon
# Pin all state documents locally
ipfs pin add <CID>
```

Gateway for island devices: `http://localhost:8080/ipfs/<CID>`

---

## Citizen Portal (Frontend)

A mobile-first PWA. Citizens use MetaMask Mobile — no app install needed.

**Stack:**
- Next.js or plain Vite + React
- wagmi + viem for contract interaction
- RainbowKit or ConnectKit for wallet connection
- IPFS for static hosting (pin the build)

**Key screens:**
1. **Dashboard** — citizen status, active proposals, treasury balance
2. **Vote** — list open proposals, cast vote, see results
3. **Propose** — submit a new proposal (law, admission, spending)
4. **Citizens** — list of all citizens + their public metadata
5. **Laws** — browse the LawRegistry, read full text via IPFS

**Offline support:**
- Service worker caches the last-known state
- Votes composed offline, broadcast when connectivity returns
- Use `localStorage` to queue pending transactions

---

## Gas & Cost Estimates (Base L2)

| Action | Approx gas | Approx cost (ETH @ $3000) |
|--------|-----------|--------------------------|
| Mint citizenship NFT | ~80,000 | ~$0.003 |
| Submit proposal | ~150,000 | ~$0.005 |
| Cast vote | ~60,000 | ~$0.002 |
| Execute proposal | ~100,000 | ~$0.003 |
| Enact law | ~50,000 | ~$0.002 |

A state of 50 citizens doing 10 governance actions/month ≈ **< $1/month total**.

---

## Security Considerations

- **Sybil resistance:** Citizenship NFTs are soulbound but an adversary could control multiple wallets. Consider adding a social attestation step (e.g. Worldcoin proof-of-personhood, or a manual in-person ceremony for island residents).
- **Key loss:** If a citizen loses their wallet private key, a governance vote can burn the old token and mint a new one to a recovery address.
- **Timelock:** All sensitive governance actions should go through a 48-hour timelock so citizens can react to malicious proposals before they execute.
- **Multisig for genesis:** The founding set should use a hardware wallet multisig (Ledger + Gnosis Safe) before the DAO is fully operational.

---

## File / Repo Structure

```
network-state/
├── contracts/
│   ├── CitizenshipNFT.sol
│   ├── StateDAO.sol
│   ├── LawRegistry.sol
│   └── interfaces/
│       └── ICitizenshipNFT.sol
├── scripts/
│   ├── deploy.ts          # deployment order script
│   ├── mintFounders.ts    # genesis citizen minting
│   └── propose.ts         # CLI for submitting proposals
├── test/
│   ├── CitizenshipNFT.test.ts
│   ├── StateDAO.test.ts
│   └── LawRegistry.test.ts
├── portal/                # frontend PWA
│   ├── src/
│   │   ├── pages/
│   │   ├── components/
│   │   └── hooks/         # wagmi contract hooks
│   └── public/
├── hardware/
│   ├── access-control/    # Raspberry Pi lock scripts
│   └── node-setup/        # local Ethereum node config
├── hardhat.config.ts
├── .env.example
└── README.md
```

---

## Quick Start (local dev)

```bash
# Install
npm install
npx hardhat compile

# Run local chain
npx hardhat node

# Deploy
npx hardhat run scripts/deploy.ts --network localhost

# Mint founding citizens (edit addresses in script first)
npx hardhat run scripts/mintFounders.ts --network localhost

# Start portal
cd portal && npm run dev
```

---

## Next Steps / Build Order

1. [ ] Write and test `CitizenshipNFT.sol` with soulbound logic
2. [ ] Deploy `StateDAO.sol` using OZ Governor wizard (https://wizard.openzeppelin.com)
3. [ ] Write `LawRegistry.sol` and wire to Governor
4. [ ] Set up Gnosis Safe, connect to Governor via Safe Module
5. [ ] Build citizen portal (start with dashboard + voting screens)
6. [ ] Set up local Base node on Raspberry Pi
7. [ ] Build NFT-gated lock prototype
8. [ ] Pilot with 3–5 founding citizens on Base testnet
9. [ ] Gradual migration to Base mainnet

---

*Generated as a technical blueprint for implementation in Claude Code.*
*Chain: Base L2 (Ethereum-compatible). Contracts: Solidity ^0.8.20. Framework: Hardhat.*
