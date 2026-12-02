import { QueryClient, QueryCache, MutationCache } from '@tanstack/react-query';
import { reportGlobalError } from '@/utils/apiErrors';

// Consultas que ya avisaron de su fallo (para no repetir el aviso en cada reintento / actualización automática)
const failedQueries = new Set();

export const queryClientInstance = new QueryClient({
	queryCache: new QueryCache({
		onError: (error, query) => {
			if (query.meta?.silent || failedQueries.has(query.queryHash)) return;
			failedQueries.add(query.queryHash);
			reportGlobalError(error, 'cargar los datos');
		},
		onSuccess: (_data, query) => { failedQueries.delete(query.queryHash); },
	}),
	// Las mutaciones que no gestionan su propio error también avisan (las que tienen onError propio no se tocan)
	mutationCache: new MutationCache({
		onError: (error, _vars, _ctx, mutation) => {
			if (mutation.options.onError) return;
			reportGlobalError(error, 'guardar los cambios');
		},
	}),
	defaultOptions: {
		queries: {
			refetchOnWindowFocus: false,
			retry: 1,
			// Los datos de cada vista se guardan en caché: al volver a una pantalla ya visitada sale al instante y solo se
			// actualiza en segundo plano si pasaron más de 5 min. Se conservan 30 min en memoria.
			staleTime: 5 * 60 * 1000,
			gcTime: 30 * 60 * 1000,
		},
	},
});
