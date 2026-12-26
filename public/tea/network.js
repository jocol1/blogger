// Independent patches against a reliable keyframe, never against the previous patch.
// Missing a replaceable position packet therefore cannot corrupt later snapshots.
(function(root) {
  'use strict';
  const copy = value => JSON.parse(JSON.stringify(value));
  function diff(before, after) {
    if (before === after) return undefined;
    if (!before || !after || typeof before !== 'object' || typeof after !== 'object' ||
        Array.isArray(before) !== Array.isArray(after) ||
        (Array.isArray(after) && before.length !== after.length) ||
        Object.keys(before).some(key => !Object.hasOwn(after,key))) return [0,after];
    const changes = [1];
    for (const key of Object.keys(after)) {
      const change = diff(before[key],after[key]);
      if (change !== undefined) changes.push(key,change);
    }
    return changes.length === 1 ? undefined : changes;
  }
  function apply(before, delta) {
    if (!delta) return copy(before);
    if (delta[0] === 0) return copy(delta[1]);
    const result = copy(before);
    for (let i=1; i<delta.length; i+=2) {
      const key = delta[i];
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      result[key] = apply(before[key],delta[i+1]);
    }
    return result;
  }
  function sender(interval=1000) {
    let base=null, sentAt=0;
    return (value, at) => {
      const row=copy(value);
      const patch=base && {id:row.id,base:base.version,version:row.version,delta:diff(base,row)};
      if (!base || row.id!==base.id || row.status!==base.status || at-sentAt>=interval ||
          JSON.stringify(patch).length>=JSON.stringify(row).length) {
        base=row;sentAt=at;return {full:copy(row)};
      }
      return {patch};
    };
  }
  function receiver() {
    const bases=new Map();
    return {
      reset() { bases.clear(); },
      full(key,row) { if(row)bases.set(key,copy(row)); return row; },
      patch(key,packet) {
        const base=bases.get(key);
        if(!base || packet.id!==base.id || packet.base!==base.version) return null;
        return apply(base,packet.delta);
      },
    };
  }
  root.TeaNetwork={sender,receiver};
})(typeof window==='undefined'?module.exports:window);
