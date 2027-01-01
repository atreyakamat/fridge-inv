import { Printer } from "lucide-react";
import type { BoxDetail } from "../../types";
import { Modal } from "./Modal";
import { BoxStatusBadge, formatDate } from "./StatusBadge";
import { isNativeApp } from "../../native";

export function BoxLabelModal({
  open,
  onClose,
  box,
}: {
  open: boolean;
  onClose: () => void;
  box: BoxDetail;
}) {
  const activeBatches = box.sample_batches.filter((b) => b.status === "ACTIVE");
  const respNames = box.responsible_users.map((u) => u.full_name).join(", ") || "Unassigned";

  return (
    <Modal open={open} onClose={onClose} title="Print Box Label" subtitle={box.location_code} maxWidth="max-w-lg">
      <div className="print-label-card rounded-lg border-2 border-slate-900 bg-white p-5">
        <div className="flex items-start justify-between border-b border-slate-300 pb-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">
              LabVault Storage Label
            </p>
            <p className="mt-0.5 font-mono text-2xl font-bold text-slate-900">{box.location_code}</p>
          </div>
          <BoxStatusBadge status={box.status} />
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
          <div>
            <span className="block text-slate-500">Fridge</span>
            <span className="font-medium text-slate-900">
              {box.fridge_code} — {box.fridge_name}
            </span>
          </div>
          <div>
            <span className="block text-slate-500">Position</span>
            <span className="font-medium text-slate-900">
              Unit {box.unit_code} · Tray {box.tray_code} · Box {box.code}
            </span>
          </div>
          <div className="col-span-2">
            <span className="block text-slate-500">Responsible User(s)</span>
            <span className="font-medium text-slate-900">{respNames}</span>
          </div>
        </div>

        <div className="mt-3 border-t border-slate-200 pt-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
            Active Sample Batches ({activeBatches.length})
          </p>
          {activeBatches.length === 0 ? (
            <p className="text-xs text-slate-500 italic">No active sample batches stored.</p>
          ) : (
            <ul className="space-y-1 text-xs">
              {activeBatches.map((b) => (
                <li key={b.id} className="flex items-center justify-between gap-2 font-mono">
                  <span className="font-medium text-slate-900">
                    {b.batch_code}: {b.serial_from}–{b.serial_to}
                  </span>
                  <span className="font-sans text-slate-500 truncate max-w-[160px]">{b.source_project}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-4 pt-2 border-t border-slate-200 flex justify-between text-[11px] text-slate-500">
          <span>Printed: {formatDate(new Date().toISOString().slice(0, 10))}</span>
          <span>LabVault Inventory System</span>
        </div>
      </div>

      <div className="no-print mt-5 flex justify-end gap-2">
        <button
          onClick={onClose}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Close
        </button>
        {!isNativeApp && (
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700"
          >
            <Printer className="h-4 w-4" />
            Print Label
          </button>
        )}
      </div>
    </Modal>
  );
}
