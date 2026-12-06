import { X } from 'lucide-react';
import { dollMaterialPart } from '../lib/materialCategories';
import { formatMaterialAmount } from '../lib/materialAmounts';
import type { AccessoryOption } from '../lib/types';

export function MaterialPlanList({
  materials,
  fabricChoice,
  onRemove,
}: {
  materials: AccessoryOption[];
  fabricChoice?: { id: string; variant: string } | null;
  onRemove?: (id: string) => void;
}) {
  return (
    <section aria-label="备料清单" className="space-y-2.5">
      <div>
        <h3 className="text-sm font-semibold text-[#382A22]">备料清单</h3>
        <p className="mt-1 text-xs leading-relaxed text-[#6E5C50]">
          按 1 只娃娃备料。天然材料可挑接近建议尺寸的实物。
        </p>
      </div>
      <ul className="space-y-1.5">
        {materials.map((material) => {
          const swatchMatch =
            fabricChoice && material.id === fabricChoice.id ? fabricChoice.variant : null;

          return (
            <li
              key={material.id}
              className="flex items-start gap-2.5 rounded-xl border border-[#E8E1D6] bg-white px-2.5 py-2 text-xs"
            >
              {material.referenceImageUrl && (
                <img
                  src={material.referenceImageUrl}
                  alt=""
                  loading="lazy"
                  className="h-10 w-10 shrink-0 rounded-md object-contain"
                />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-medium text-[#382A22]">{material.label}</span>
                  <span className="text-[11px] text-[#6E5C50]">
                    {dollMaterialPart(material, materials)}
                  </span>
                  {swatchMatch && (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#EAF2EC] text-[#2F5B4F] border border-[#C6DACB] text-[10px] font-medium">
                      色样：{swatchMatch}
                    </span>
                  )}
                </div>
                {material.amounts?.map((amount, index) => (
                  <p
                    key={index}
                    className="font-medium tabular-nums leading-relaxed text-[#26544A]"
                  >
                    {formatMaterialAmount(amount)}
                  </p>
                ))}
              </div>
              {onRemove && materials.length > 1 && (
                <button
                  type="button"
                  onClick={() => onRemove(material.id)}
                  aria-label={`移除 ${material.label}`}
                  className="p-1 text-[#9A887B] hover:text-[#9E3D2E] transition-colors shrink-0 rounded-md"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
