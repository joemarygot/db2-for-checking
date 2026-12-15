/** Builds the `columns` value of a backend export from the table's visible fields.
 *
 * @param visibleFields - Fields of the columns the table shows, in display order
 * @param columnKeys - Maps a table field to the backend column key it exports as
 *
 * @returns Comma-separated backend column keys in display order. Fields with no backend key (eg.
 * the actions column or `#`) are left out; when none map, every key in `columnKeys` is returned so
 * the required `columns` value is never empty.
 */
export function toExportColumns(
    visibleFields: readonly string[],
    columnKeys: Readonly<Record<string, string>>,
): string {
    const keys = visibleFields
        .map((field) => columnKeys[field])
        .filter((key): key is string => !!key);

    return (keys.length ? keys : Object.values(columnKeys)).join(',');
}
