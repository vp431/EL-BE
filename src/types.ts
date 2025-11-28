export type OrderStatus = 'pending' | 'routing' | 'building' | 'submitted' | 'confirmed' | 'failed';

export type DexName = 'raydium' | 'meteora';

export interface OrderData {
  orderId: string;
  tokenIn: string;
  tokenOut: string;
  amountIn: number;
}

export interface DexQuote {
  dex: DexName;
  price: number;
  amountOut: number;
  fee: number;
}

export interface OrderUpdate {
  orderId: string;
  status: OrderStatus;
  dex?: DexName;
  price?: number;
  amountOut?: number;
  txHash?: string;
  error?: string;
  timestamp: number;
}

export interface OrderResult {
  orderId: string;
  status: OrderStatus;
  dexUsed?: DexName;
  price?: number;
  amountOut?: number;
  txHash?: string;
  error?: string;
}
