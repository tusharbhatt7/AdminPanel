import { createContext, useContext } from 'react';

export const SosContext = createContext({ alerts: [], status: 'off', soundReady: false, acknowledge: () => {} });
export const useSos = () => useContext(SosContext);
