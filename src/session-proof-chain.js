import { PublicKey } from '@solana/web3.js';
import { program } from './chain.js';
import * as sessions from './sessions.js';

export const PROOF_PROGRAM = new PublicKey('527WzSew41ubMfrxxpP8WdzVR6j7LJnjfHgMeF2M8vY');
export const SESSION_PROGRAM = sessions.SESSION_PROGRAM;
const checked = fn => (...args) => {
  if (!program?.equals(PROOF_PROGRAM)) throw new Error('This proof requires its isolated program configuration.');
  return fn(...args);
};
export const tokenAddress = checked(sessions.tokenAddress);
export const scopeAddress = checked(sessions.scopeAddress);
export const sessionInstructions = checked(sessions.sessionInstructions);
export const sessionMoveInstruction = checked(sessions.sessionMoveInstruction);
export const authorize = checked(sessions.authorize);
export const assertAvailable = checked(sessions.assertAvailable);
export const move = checked(sessions.move);
