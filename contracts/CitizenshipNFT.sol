// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721Votes.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import "./interfaces/ICitizenshipNFT.sol";

/// @title CitizenshipNFT
/// @notice Soulbound ERC721 with voting power for the Network State DAO.
///         Tokens cannot be transferred — only minted and burned by the owner.
contract CitizenshipNFT is ERC721, EIP712, ERC721Votes, Ownable, ICitizenshipNFT {
    /// @notice Auto-incrementing token ID counter; starts at 1
    uint256 private _nextTokenId = 1;

    /// @notice Maps a citizen address to their token ID (0 = not a citizen)
    mapping(address => uint256) private _addressToTokenId;

    // ────────────────────────────────────────────────────────────────────────
    // Events
    // ────────────────────────────────────────────────────────────────────────

    event CitizenshipMinted(address indexed to, uint256 indexed tokenId);
    event CitizenshipBurned(address indexed from, uint256 indexed tokenId);

    // ────────────────────────────────────────────────────────────────────────
    // Constructor
    // ────────────────────────────────────────────────────────────────────────

    constructor(address initialOwner)
        ERC721("Network State Citizenship", "NSC")
        EIP712("Network State Citizenship", "1")
        Ownable(initialOwner)
    {}

    // ────────────────────────────────────────────────────────────────────────
    // ICitizenshipNFT
    // ────────────────────────────────────────────────────────────────────────

    /// @notice Mint a citizenship NFT to `to`. Reverts if `to` is already a citizen.
    function mint(address to) external override onlyOwner {
        require(_addressToTokenId[to] == 0, "CitizenshipNFT: already a citizen");
        uint256 tokenId = _nextTokenId++;
        _addressToTokenId[to] = tokenId;
        _safeMint(to, tokenId);
        emit CitizenshipMinted(to, tokenId);
    }

    /// @notice Burn the citizenship NFT with `tokenId`. Reverts if token doesn't exist.
    function burn(uint256 tokenId) external override onlyOwner {
        address owner = ownerOf(tokenId); // reverts if nonexistent
        _addressToTokenId[owner] = 0;
        _burn(tokenId);
        emit CitizenshipBurned(owner, tokenId);
    }

    /// @notice Returns true if `account` currently holds a citizenship NFT.
    function isCitizen(address account) external view override returns (bool) {
        uint256 id = _addressToTokenId[account];
        if (id == 0) return false;
        // Also verify the mapping is consistent (handles edge cases after burn)
        return _ownerOf(id) == account;
    }

    /// @notice Returns the token ID held by `account`. Reverts if not a citizen.
    function tokenIdOf(address account) external view returns (uint256) {
        uint256 id = _addressToTokenId[account];
        require(id != 0 && _ownerOf(id) == account, "CitizenshipNFT: not a citizen");
        return id;
    }

    // ────────────────────────────────────────────────────────────────────────
    // Soulbound — block all transfers (only mint & burn are allowed)
    // ────────────────────────────────────────────────────────────────────────

    /// @dev Override _update (OZ v5) to prevent transfers.
    ///      Mint  : from == address(0)  → allowed
    ///      Burn  : to   == address(0)  → allowed
    ///      Transfer: both non-zero     → revert
    function _update(
        address to,
        uint256 tokenId,
        address auth
    ) internal override(ERC721, ERC721Votes) returns (address) {
        address from = _ownerOf(tokenId);
        if (from != address(0) && to != address(0)) {
            revert("CitizenshipNFT: soulbound token cannot be transferred");
        }
        return super._update(to, tokenId, auth);
    }

    /// @dev Required override for ERC721Votes.
    function _increaseBalance(address account, uint128 value)
        internal
        override(ERC721, ERC721Votes)
    {
        super._increaseBalance(account, value);
    }

    // ────────────────────────────────────────────────────────────────────────
    // Misc overrides
    // ────────────────────────────────────────────────────────────────────────

    /// @dev Clock mode for EIP-6372 (block-number based voting).
    function clock() public view override returns (uint48) {
        return uint48(block.number);
    }

    // solhint-disable-next-line func-name-mixedcase
    function CLOCK_MODE() public pure override returns (string memory) {
        return "mode=blocknumber&from=default";
    }
}
