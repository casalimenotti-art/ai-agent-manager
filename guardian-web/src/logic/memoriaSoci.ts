export const SOCI_MEMORIA = ['menotti', 'amico1', 'amico2'] as const;
export const puoVotareMemoria = (id: string) => SOCI_MEMORIA.some((socio) => socio === id);
