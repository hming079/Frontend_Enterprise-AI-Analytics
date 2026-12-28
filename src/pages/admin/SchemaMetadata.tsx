import { useState } from 'react';
import { GitBranch, Key, Link, RefreshCw, Save, Edit, Check } from 'lucide-react';
import { schemaData } from '../../data/mock';

const metadataMap: Record<string, { businessName: string; description: string; synonyms: string[]; formula?: string }> = {
  revenue: {
    businessName: 'Revenue',
    description: 'Total value of completed sales in the reporting period',
    synonyms: ['revenue', 'sales amount', 'total sales', 'income'],
    formula: 'quantity × unit_price',
  },
  quantity: {
    businessName: 'Quantity Sold',
    description: 'Number of product units sold in the transaction',
    synonyms: ['qty', 'units sold', 'amount'],
  },
  unit_price: {
    businessName: 'Unit Price',
    description: 'Selling price of one product unit at the time of the transaction',
    synonyms: ['price', 'unit cost', 'selling price'],
  },
  date: {
    businessName: 'Transaction Date',
    description: 'Date the sales transaction took place',
    synonyms: ['transaction date', 'sale date', 'order date'],
  },
};

export default function SchemaMetadata() {
  const [selectedTable, setSelectedTable] = useState('sales');
  const [selectedColumn, setSelectedColumn] = useState<string | null>('revenue');
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSave = async () => {
    setSaved(true);
    setEditing(false);
    await new Promise(r => setTimeout(r, 1500));
    setSaved(false);
  };

  const meta = selectedColumn ? metadataMap[selectedColumn] : null;

  return (
    <div className="p-4 md:p-6 animate-fade-in space-y-4">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <GitBranch size={20} className="text-primary-600" />
            <h2 className="text-xl font-700 text-slate-900">Schema & Metadata</h2>
          </div>
          <p className="text-sm text-slate-500 mt-0.5">Manage database schema and AI semantic metadata for Text-to-SQL.</p>
        </div>
        <div className="flex items-center gap-2">
          <button className="flex items-center gap-2 px-4 py-2 border border-slate-200 text-xs font-500 text-slate-700 hover:bg-slate-50 rounded-lg">
            <RefreshCw size={13} />Sync Schema
          </button>
          <button
            onClick={handleSave}
            className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-600 rounded-lg transition-colors"
          >
            {saved ? <><Check size={13} />Saved!</> : <><Save size={13} />Save Metadata</>}
          </button>
        </div>
      </div>

      {/* Data source badge */}
      <div className="flex items-center gap-2">
        <span className="text-xs text-slate-500">Data Source:</span>
        <span className="text-xs font-500 text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          Maven Toys Demo Database (PostgreSQL)
        </span>
        <span className="text-xs text-slate-500">12 tables · Last synced 2 min ago</span>
      </div>

      <div className="flex flex-col lg:flex-row gap-4 lg:h-[calc(100dvh-280px)] lg:min-h-96">
        {/* Tables panel */}
        <div className="w-full lg:w-48 max-lg:max-h-60 flex-shrink-0 bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col">
          <div className="px-3 py-2.5 border-b border-slate-100">
            <span className="text-xs font-600 text-slate-500 uppercase tracking-wide">Tables</span>
          </div>
          <div className="flex-1 overflow-y-auto py-1">
            {schemaData.tables.map(table => (
              <button
                key={table}
                onClick={() => { setSelectedTable(table); setSelectedColumn(null); }}
                className={`w-full flex items-center gap-2 px-3 py-2 text-xs text-left transition-colors ${
                  selectedTable === table ? 'bg-primary-50 text-primary-700 font-500' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="w-1.5 h-1.5 rounded-full bg-slate-300 flex-shrink-0" />
                {table}
              </button>
            ))}
          </div>
        </div>

        {/* Columns panel */}
        <div className="w-full lg:w-72 max-lg:max-h-80 flex-shrink-0 bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <span className="text-sm font-600 text-slate-900 font-mono">{selectedTable}</span>
              <span className="text-xs text-slate-500">{schemaData.columns.length} columns</span>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto" tabIndex={0} role="region" aria-label="Columns">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  <th className="px-3 py-2 text-left text-xs font-600 text-slate-500 uppercase tracking-wide">Column</th>
                  <th className="px-3 py-2 text-left text-xs font-600 text-slate-500 uppercase tracking-wide">Type</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {schemaData.columns.map(col => (
                  <tr
                    key={col.name}
                    onClick={() => setSelectedColumn(col.name)}
                    className={`border-t border-slate-50 cursor-pointer transition-colors ${
                      selectedColumn === col.name ? 'bg-primary-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        {col.pk && <Key size={9} className="text-amber-500 flex-shrink-0" />}
                        {col.fk && <Link size={9} className="text-sky-500 flex-shrink-0" />}
                        <span className={`font-mono ${selectedColumn === col.name ? 'text-primary-700 font-600' : 'text-slate-700'}`}>{col.name}</span>
                        {!col.nullable && <span className="text-red-600 text-xs">*</span>}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600 text-xs font-mono">{col.type}</td>
                    <td className="px-3 py-2.5">
                      {metadataMap[col.name] && (
                        <span className="w-1.5 h-1.5 rounded-full bg-sky-400 inline-block" title="Has semantic metadata" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Metadata panel */}
        <div className="flex-1 bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-5 py-3 border-b border-slate-100">
            <div>
              <span className="text-sm font-600 text-slate-900">Semantic Metadata</span>
              {selectedColumn && <span className="ml-2 font-mono text-xs text-slate-500">→ {selectedTable}.{selectedColumn}</span>}
            </div>
            {selectedColumn && (
              <button
                onClick={() => setEditing(!editing)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-600 font-500"
              >
                <Edit size={12} />{editing ? 'Cancel' : 'Edit'}
              </button>
            )}
          </div>

          {!selectedColumn ? (
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center">
                <GitBranch size={32} className="text-slate-400 mx-auto mb-3" />
                <p className="text-sm text-slate-500">Select a column to view and edit its semantic metadata</p>
                <p className="text-xs text-slate-400 mt-1">Metadata is used by the AI Text-to-SQL engine</p>
              </div>
            </div>
          ) : meta ? (
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <div className="p-3 bg-sky-50 border border-sky-200 rounded-lg">
                <p className="text-xs font-600 text-sky-700 uppercase tracking-wide mb-1">AI Metadata Notice</p>
                <p className="text-xs text-sky-700">This metadata is used by the Text-to-SQL engine to map business terminology to the correct database columns.</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="schemametadata-business-name" className="block text-xs font-600 text-slate-500 uppercase tracking-wide mb-2">Business Name</label>
                  {editing ? (
                    <input id="schemametadata-business-name" defaultValue={meta.businessName} className="w-full px-3 py-2 text-sm border border-primary-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500/40" />
                  ) : (
                    <p className="text-sm font-500 text-slate-900">{meta.businessName}</p>
                  )}
                </div>
                <div>
                  <p className="block text-xs font-600 text-slate-500 uppercase tracking-wide mb-2">Technical Column</p>
                  <p className="text-sm font-mono text-slate-700">{selectedTable}.{selectedColumn}</p>
                </div>
              </div>

              <div>
                <label htmlFor="schemametadata-description" className="block text-xs font-600 text-slate-500 uppercase tracking-wide mb-2">Description</label>
                {editing ? (
                  <textarea id="schemametadata-description" defaultValue={meta.description} rows={2} className="w-full px-3 py-2 text-sm border border-primary-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500/40 resize-none" />
                ) : (
                  <p className="text-sm text-slate-700 leading-relaxed">{meta.description}</p>
                )}
              </div>

              <div>
                <p className="block text-xs font-600 text-slate-500 uppercase tracking-wide mb-2">Synonyms / Aliases</p>
                <div className="flex flex-wrap gap-1.5">
                  {meta.synonyms.map(s => (
                    <span key={s} className="px-2 py-1 text-xs bg-primary-50 border border-primary-200 text-primary-700 rounded-lg font-mono">
                      {s}
                    </span>
                  ))}
                  {editing && (
                    <button className="px-2 py-1 text-xs border border-dashed border-slate-300 text-slate-500 rounded-lg">+ Add</button>
                  )}
                </div>
              </div>

              {meta.formula && (
                <div>
                  <p className="block text-xs font-600 text-slate-500 uppercase tracking-wide mb-2">Computation Formula</p>
                  <div className="px-3 py-2 bg-slate-900 rounded-lg">
                    <code className="text-xs font-mono text-emerald-400">{meta.formula}</code>
                  </div>
                </div>
              )}

              {editing && (
                <button onClick={handleSave} className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-600 rounded-lg transition-colors">
                  <Save size={12} />Save Changes
                </button>
              )}
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center">
                <p className="text-sm text-slate-500">No semantic metadata defined for</p>
                <p className="font-mono text-sm text-slate-600 mt-1">{selectedTable}.{selectedColumn}</p>
                <button className="mt-4 px-4 py-2 text-xs bg-primary-600 text-white rounded-lg font-500 hover:bg-primary-700">
                  Add Metadata
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
