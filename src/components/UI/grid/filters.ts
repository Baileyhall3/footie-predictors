import { reactive } from "vue"

export type Operator = '=' | '>' | '<' | '!='

export interface Query {
    field: string,
    queryValue: any,
    operator?: Operator
}

export type GridFilterState = {
    activeFilters?: Query[],
    apply: (filterQuery: Query) => void,
    parse: (filterQuery: Query) => void,
    clear: (field: string) => void,
    clearAll: () => void
}

/** Creates the filters of ONE grid. Every grid needs its own, or filters leak between tables. */
export function createGridFilterState(): GridFilterState {
    const state: GridFilterState = reactive<GridFilterState>({
        activeFilters: [],
        /** One filter per column: applying a new one replaces the column's previous filter. */
        apply: (filterQuery) => {
            state.activeFilters = [
                ...(state.activeFilters ?? []).filter(x => x.field !== filterQuery.field),
                filterQuery,
            ];
        },
        parse: (filterQuery) => console.log('parsed filter string ', filterQuery),
        clear: (field) => {
            state.activeFilters = state.activeFilters?.filter(x => x.field !== field);
        },
        clearAll: () => {
            state.activeFilters = [];
        },
    });
    return state;
}
