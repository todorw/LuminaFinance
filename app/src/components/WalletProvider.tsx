"use client";

import { FC, ReactNode, useMemo } from "react";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletAdapterNetwork } from "@solana/wallet-adapter-base";
import { WalletModalProvider }  from "@solana/wallet-adapter-react-ui";
import {
  PhantomWalletAdapter,
  SolflareWalletAdapter,
  BackpackWalletAdapter,
} from "@solana/wallet-adapter-wallets";
import { clusterApiUrl } from "@solana/web3.js";

// Import wallet adapter default CSS
import "@solana/wallet-adapter-react-ui/styles.css";

interface Props { children: ReactNode }

export const WalletContextProvider: FC<Props> = ({ children }) => {
  const network  = (process.env.NEXT_PUBLIC_SOLANA_NETWORK as WalletAdapterNetwork)
    ?? WalletAdapterNetwork.Devnet;

  const endpoint = process.env.NEXT_PUBLIC_RPC_URL
    ?? clusterApiUrl(network);

  const wallets = useMemo(() => [
    new PhantomWalletAdapter(),
    new SolflareWalletAdapter(),
    new BackpackWalletAdapter(),
  ], [network]);

  return (
    <ConnectionProvider endpoint={endpoint}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>
          {children}
        </WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
};
