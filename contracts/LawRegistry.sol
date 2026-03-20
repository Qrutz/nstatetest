// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/Ownable.sol";

/// @title LawRegistry
/// @notice Stores enacted laws passed by the Network State DAO.
///         The owner is expected to be the TimelockController, so only
///         successful DAO proposals can enact or repeal laws.
contract LawRegistry is Ownable {
    // ────────────────────────────────────────────────────────────────────────
    // Types
    // ────────────────────────────────────────────────────────────────────────

    struct Law {
        uint256 id;
        string title;
        bytes32 contentHash;
        string ipfsCID;
        uint256 passedAt;
        uint256 proposalId;
        bool active;
    }

    // ────────────────────────────────────────────────────────────────────────
    // Storage
    // ────────────────────────────────────────────────────────────────────────

    mapping(uint256 => Law) public laws;
    uint256 public lawCount;

    // ────────────────────────────────────────────────────────────────────────
    // Events
    // ────────────────────────────────────────────────────────────────────────

    event LawEnacted(
        uint256 indexed lawId,
        string title,
        bytes32 contentHash,
        string ipfsCID,
        uint256 proposalId
    );

    event LawRepealed(uint256 indexed lawId);

    // ────────────────────────────────────────────────────────────────────────
    // Constructor
    // ────────────────────────────────────────────────────────────────────────

    constructor(address initialOwner) Ownable(initialOwner) {}

    // ────────────────────────────────────────────────────────────────────────
    // Mutating functions (onlyOwner = Timelock / DAO)
    // ────────────────────────────────────────────────────────────────────────

    /// @notice Enact a new law. Called via a successful DAO proposal.
    function enact(
        string calldata title,
        bytes32 contentHash,
        string calldata ipfsCID,
        uint256 proposalId
    ) external onlyOwner returns (uint256 lawId) {
        lawId = ++lawCount;
        laws[lawId] = Law({
            id: lawId,
            title: title,
            contentHash: contentHash,
            ipfsCID: ipfsCID,
            passedAt: block.timestamp,
            proposalId: proposalId,
            active: true
        });
        emit LawEnacted(lawId, title, contentHash, ipfsCID, proposalId);
    }

    /// @notice Repeal an active law.
    function repeal(uint256 lawId) external onlyOwner {
        require(lawId > 0 && lawId <= lawCount, "LawRegistry: law does not exist");
        require(laws[lawId].active, "LawRegistry: law already repealed");
        laws[lawId].active = false;
        emit LawRepealed(lawId);
    }

    // ────────────────────────────────────────────────────────────────────────
    // View functions
    // ────────────────────────────────────────────────────────────────────────

    /// @notice Retrieve a law by its sequential ID.
    function getLaw(uint256 id) external view returns (Law memory) {
        require(id > 0 && id <= lawCount, "LawRegistry: law does not exist");
        return laws[id];
    }
}
