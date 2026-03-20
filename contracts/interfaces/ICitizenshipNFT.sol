// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface ICitizenshipNFT {
    /// @notice Mint a citizenship NFT to the given address
    function mint(address to) external;

    /// @notice Burn a citizenship NFT by token ID
    function burn(uint256 tokenId) external;

    /// @notice Returns true if the address currently holds a citizenship NFT
    function isCitizen(address account) external view returns (bool);
}
