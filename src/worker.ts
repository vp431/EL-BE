import { Worker, Job } from 'bullmq';
import { redis } from './redis';
import { saveOrder, updateOrderStatus } from './db';
import { getBestQuote, executeSwap } from './dex';
import { OrderData, OrderUpdate } from './types';

async function publishUpdate(orderId: string, status: string, data?: any) {
  const update: OrderUpdate = {
    orderId,
    status: status as any,
    timestamp: Date.now(),
    ...data,
  };
  await redis.publish(`order:${orderId}`, JSON.stringify(update));
}

async function processOrder(job: Job<OrderData>) {
  const { orderId, tokenIn, tokenOut, amountIn } = job.data;
  
  console.log(`Processing order ${orderId}`);
  
  try {
    await publishUpdate(orderId, 'pending');
    await updateOrderStatus(orderId, 'pending');

    await publishUpdate(orderId, 'routing');
    await updateOrderStatus(orderId, 'routing');
    
    const bestQuote = await getBestQuote(tokenIn, tokenOut, amountIn);
    console.log(`Best quote from ${bestQuote.dex}: ${bestQuote.amountOut} at price ${bestQuote.price}`);

    await publishUpdate(orderId, 'building', {
      dex: bestQuote.dex,
      price: bestQuote.price,
      amountOut: bestQuote.amountOut,
    });
    await updateOrderStatus(orderId, 'building', {
      dex: bestQuote.dex,
      price: bestQuote.price,
      amountOut: bestQuote.amountOut,
    });

    await publishUpdate(orderId, 'submitted');
    await updateOrderStatus(orderId, 'submitted');

    const result = await executeSwap(
      bestQuote.dex,
      tokenIn,
      tokenOut,
      amountIn,
      bestQuote.amountOut
    );

    await publishUpdate(orderId, 'confirmed', {
      txHash: result.txHash,
      amountOut: result.actualAmountOut,
      dex: bestQuote.dex,
      price: result.actualAmountOut / amountIn,
    });
    await updateOrderStatus(orderId, 'confirmed', {
      txHash: result.txHash,
      amountOut: result.actualAmountOut,
      price: result.actualAmountOut / amountIn,
    });

    console.log(`Order ${orderId} confirmed: ${result.txHash}`);
    
  } catch (error: any) {
    console.error(`Order ${orderId} failed:`, error.message);
    
    await publishUpdate(orderId, 'failed', {
      error: error.message,
    });
    await updateOrderStatus(orderId, 'failed', {
      error: error.message,
    });

    throw error;
  }
}

const worker = new Worker<OrderData>('orders', processOrder, {
  connection: redis,
  concurrency: 10,
  limiter: {
    max: 100,
    duration: 60000,
  },
});

worker.on('completed', (job: Job) => {
  console.log(`Job ${job.id} completed`);
});

worker.on('failed', (job: Job | undefined, err: Error) => {
  console.log(`Job ${job?.id} failed with ${err.message}`);
});

console.log('Worker started');