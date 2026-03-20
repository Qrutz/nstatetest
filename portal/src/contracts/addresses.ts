/**
 * Contract addresses for the Network State contracts deployed on Hardhat localhost.
 *
 * IMPORTANT: Replace the placeholder values below with the actual deployed contract
 * addresses after running your Hardhat deployment script.
 *
 * To get the addresses, run:
 *   cd /Users/qrutz/nstatetest
 *   npx hardhat run scripts/deploy.ts --network localhost
 *
 * Then copy the addresses printed to the console into this file.
 */

export const CONTRACT_ADDRESSES = {
  CitizenshipNFT: '0x959922bE3CAee4b8Cd9a407cc3ac1C251C2007B1' as `0x${string}`,
  StateDAO:       '0x68B1D87F95878fE05B998F19b66F4baba5De1aed' as `0x${string}`,
  LawRegistry:   '0x3Aa5ebB10DC797CAC828524e59A333d0A371443c' as `0x${string}`,
} as const
