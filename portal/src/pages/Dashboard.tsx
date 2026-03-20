import { Link } from 'react-router-dom'
import { useAccount, useReadContract } from 'wagmi'
import { ConnectButton } from '@rainbow-me/rainbowkit'
import StatCard from '../components/StatCard'
import { CONTRACT_ADDRESSES } from '../contracts/addresses'
import CitizenshipNFTArtifact from '../../../artifacts/contracts/CitizenshipNFT.sol/CitizenshipNFT.json'
import LawRegistryArtifact from '../../../artifacts/contracts/LawRegistry.sol/LawRegistry.json'

const citizenshipABI = CitizenshipNFTArtifact.abi
const lawRegistryABI = LawRegistryArtifact.abi

export default function Dashboard() {
  const { address, isConnected } = useAccount()

  // Total citizens (total supply via balanceOf is per-address; use nextTokenId or totalSupply if exists)
  // CitizenshipNFT doesn't expose totalSupply directly — we use balanceOf(address) for citizenship check
  // and we'll show a placeholder count. We rely on events for the full list.

  const { data: lawCount, isLoading: lawCountLoading } = useReadContract({
    address: CONTRACT_ADDRESSES.LawRegistry,
    abi: lawRegistryABI,
    functionName: 'lawCount',
  })

  const { data: isCitizen, isLoading: citizenLoading } = useReadContract({
    address: CONTRACT_ADDRESSES.CitizenshipNFT,
    abi: citizenshipABI,
    functionName: 'isCitizen',
    args: address ? [address] : undefined,
    query: { enabled: !!address },
  })

  const { data: citizenBalance, isLoading: balanceLoading } = useReadContract({
    address: CONTRACT_ADDRESSES.CitizenshipNFT,
    abi: citizenshipABI,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    query: { enabled: !!address },
  })

  return (
    <div className="max-w-5xl">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white mb-1">Dashboard</h1>
        <p className="text-gray-500 text-sm">Network State Governance Overview</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <StatCard
          label="Active Laws"
          value={lawCount !== undefined ? Number(lawCount) : '—'}
          loading={lawCountLoading}
        />
        <StatCard
          label="Your Citizenship"
          value={
            !isConnected
              ? 'Not Connected'
              : citizenLoading || balanceLoading
              ? '...'
              : isCitizen
              ? 'Citizen'
              : 'Not a Citizen'
          }
          loading={false}
        />
        <StatCard
          label="Network"
          value="Hardhat (31337)"
          loading={false}
        />
      </div>

      {/* Wallet status */}
      {!isConnected && (
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 mb-8">
          <p className="text-gray-400 mb-4 text-sm">
            Connect your wallet to interact with the network state contracts.
            Make sure MetaMask is pointing to <code className="text-indigo-400">localhost:8545</code> with chain ID <code className="text-indigo-400">31337</code>.
          </p>
          <ConnectButton />
        </div>
      )}

      {isConnected && (
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-6 mb-8">
          <p className="text-xs text-gray-500 uppercase tracking-widest mb-2">Connected Wallet</p>
          <p className="font-mono text-sm text-gray-200 break-all">{address}</p>
          {!citizenLoading && (
            <p className="mt-2 text-sm">
              Citizenship status:{' '}
              {isCitizen ? (
                <span className="text-green-400 font-semibold">Active Citizen</span>
              ) : (
                <span className="text-yellow-500 font-semibold">Not a Citizen</span>
              )}
            </p>
          )}
        </div>
      )}

      {/* Quick links */}
      <div>
        <h2 className="text-lg font-semibold text-white mb-4">Quick Links</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { to: '/citizens',  title: 'Citizens',      desc: 'View all citizenship holders' },
            { to: '/proposals', title: 'Proposals',     desc: 'Browse and vote on proposals' },
            { to: '/laws',      title: 'Laws',          desc: 'Browse enacted laws' },
            { to: '/propose',   title: 'New Proposal',  desc: 'Submit a governance proposal' },
          ].map(({ to, title, desc }) => (
            <Link
              key={to}
              to={to}
              className="bg-gray-900 border border-gray-800 rounded-lg p-4 hover:border-indigo-700 hover:bg-gray-800 transition-colors"
            >
              <p className="font-semibold text-white mb-1">{title}</p>
              <p className="text-xs text-gray-500">{desc}</p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}
