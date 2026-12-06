import { X } from 'lucide-react';
import { dollMaterialPart, isDollBodyMaterial } from '../lib/materialCategories';
import { formatMaterialAmount } from '../lib/materialAmounts';
import { getPersonaHairColor } from '../lib/personaHairColors';
import type { AccessoryOption } from '../lib/types';

function isFaceItem(item: Pick<AccessoryOption, 'id'>): boolean {
  return item.id === 'kit_toy_eyes_nose' || item.id === 'kit_resin_eyes';
}

function itemDisplayPriority(item: AccessoryOption): number {
  if (item.category === 'yarn_hair') return 0;
  if (item.category === 'fabric_outfit') return 1;
  if (!isDollBodyMaterial(item) && !isFaceItem(item)) return 2;
  if (isDollBodyMaterial(item)) return 3;
  return 4;
}

export function MaterialPlanList({
  materials,
  personaMbti,
  fabricChoice,
  photoMatchedIds,
  personaAccentIds,
  onRemove,
}: {
  materials: AccessoryOption[];
  personaMbti?: string | null;
  fabricChoice?: { id: string; variant: string } | null;
  photoMatchedIds?: readonly string[];
  personaAccentIds?: readonly string[];
  onRemove?: (id: string) => void;
}) {
  const hairColor = personaMbti ? getPersonaHairColor(personaMbti) : undefined;
  const photoMatchedSet = new Set(photoMatchedIds ?? []);
  const personaAccentSet = new Set(
    (personaAccentIds ?? []).filter(
      (id) => !isFaceItem({ id }) && id !== 'kit_half_bowl' && id !== 'kit_plant_bowl',
    ),
  );
  const orderedMaterials = [...materials].sort(
    (a, b) => itemDisplayPriority(a) - itemDisplayPriority(b),
  );

  return (
    <section aria-label="备料清单" className="space-y-2.5">
      <div>
        <h3 className="text-sm font-semibold text-[#382A22]">备料清单</h3>
        <p className="mt-1 text-xs leading-relaxed text-[#6E5C50]">
          按 1 只娃娃备料（特色发色、布样与专属饰件置顶展示）。天然材料可挑接近建议尺寸的实物。
        </p>
      </div>
      <ul className="space-y-1.5">
        {orderedMaterials.map((material) => {
          const swatchMatch =
            fabricChoice && material.id === fabricChoice.id ? fabricChoice.variant : null;
          const isHairRow = material.category === 'yarn_hair' && Boolean(hairColor);
          const isPhotoMatched = photoMatchedSet.has(material.id);
          const isPersonaAccent =
            !isPhotoMatched &&
            !isDollBodyMaterial(material) &&
            !isFaceItem(material) &&
            material.category !== 'yarn_hair' &&
            material.category !== 'fabric_outfit' &&
            personaAccentSet.has(material.id);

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
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-medium text-[#382A22]">{material.label}</span>
                  <span className="text-[11px] text-[#6E5C50]">
                    {dollMaterialPart(material, materials)}
                  </span>
                  {isHairRow && hairColor && (
                    <span className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-[#FAF3E6] text-[#5C3D24] border border-[#E5D3B3] text-[10px] font-medium">
                      <img
                        src={hairColor.swatchImageUrl}
                        alt={hairColor.colorName}
                        className="h-3 w-5 rounded-[2px] object-cover border border-[#D4C3A3]"
                      />
                      <span>
                        发色：#{hairColor.code} {hairColor.colorName}
                      </span>
                    </span>
                  )}
                  {swatchMatch && (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#EAF2EC] text-[#2F5B4F] border border-[#C6DACB] text-[10px] font-medium">
                      色样：{swatchMatch}
                    </span>
                  )}
                  {isPhotoMatched && (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#F0F4F8] text-[#335C7D] border border-[#CBD9E6] text-[10px] font-medium">
                      照片呼应
                    </span>
                  )}
                  {isPersonaAccent && (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#F5EFE6] text-[#6B4E35] border border-[#E3D5C1] text-[10px] font-medium">
                      人格专属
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
