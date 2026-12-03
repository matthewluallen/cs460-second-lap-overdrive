// Model-agnostic car identity badge. Works for ANY car type — every model in
// vehicles.json, an unidentified car (model 0/absent), or an unknown model number —
// without per-car artwork. Identity = the car's unique colour + its name + a generic
// shape (car or truck, from the model's truck flag). Pure; renderers draw `path`.
export const CAR_GLYPH = 'M 0 -14 L 10 12 Q 0 17 -10 12 Z';           // a simple wedge
export const TRUCK_GLYPH = 'M -9 -14 L 7 -14 L 7 4 L 11 4 L 11 13 L -11 13 L -11 4 L -9 4 Z'; // a boxy cab

export function carBadge(model, {name, color, vehicles} = {}) {
  const spec = vehicles && vehicles.models ? vehicles.models[String(model)] : null;
  const known = !!spec;
  const modelName = spec?.name ?? (model === 0 || model === null || model === undefined ? 'Unidentified car' : 'Unknown model');
  const truck = !!spec?.truck;
  const label = (typeof name === 'string' && name.trim()) ? name.trim() : modelName;
  return {
    model: model ?? null, modelName, label, known, truck,
    shape: truck ? 'truck' : 'car',
    path: truck ? TRUCK_GLYPH : CAR_GLYPH,
    color: typeof color === 'string' && color ? color : null
  };
}
