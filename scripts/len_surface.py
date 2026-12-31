"""Transfer visible stitch and face details to the estimated 3D surface."""
import numpy as np
import trimesh
from scipy.ndimage import distance_transform_edt, gaussian_filter, minimum_filter
from scipy.sparse import coo_matrix, diags
from scipy.spatial import cKDTree
from skimage.color import rgb2lab


def visibility(xy, z):
    # A small depth buffer prevents painting a face on the back of the head.
    u, v = np.clip(xy * 150, 0, 149).astype(int).T
    buf = np.full((150, 150), -np.inf)
    np.maximum.at(buf, (v, u), z)
    return np.clip(1.2 - (buf[v, u] - z) * 30, 0, 1)


def sample_yarn(image, xy):
    """Sample between pixels so thin embroidered curves don't become stair steps."""
    scale = np.array([image.shape[1] - 1, image.shape[0] - 1])
    pixels = xy.clip(0, 1) * scale
    low = pixels.astype(int)
    x, y = low.T
    right, below = np.minimum(low + 1, scale).T
    u, v = (pixels - low).T
    upper = image[y, x] * (1-u[:, None]) + image[y, right] * u[:, None]
    lower = image[below, x] * (1-u[:, None]) + image[below, right] * u[:, None]
    return upper * (1-v[:, None]) + lower * v[:, None]


def smoother(faces, count):
    # Average each vertex with its neighbors on the surface.
    pairs = np.vstack([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])
    pairs = np.vstack([pairs, pairs[:, ::-1]])
    links = coo_matrix((np.ones(len(pairs)), pairs.T), shape=(count, count)).tocsr()
    links.data[:] = 1
    links = links + diags(np.ones(count))
    return diags(1 / np.asarray(links.sum(axis=1)).ravel()) @ links


def stitch_rows(xyz, normals):
    """Blend small staggered yarn loops over the three principal planes."""
    x, y, z = xyz.T
    def stitches(u, v):
        row = 33*v + .19*np.sin(13*u + 3*v) + .08*np.sin(25*v-8*u)
        column = u * 27 + .5*np.floor(row)
        a = np.abs(column % 1 - .5)
        b = row % 1
        yarn = a - (.125 + .21*b)
        strand = np.maximum(0, 1 - (yarn/.26)**2)**.5
        ridge = np.sin(np.pi*b)**.38
        return .81 + .33*strand*ridge - .06*np.sin(yarn*12)
    blend = np.abs(normals)**4
    pattern = (blend[:, 0]*stitches(z, y) + blend[:, 1]*stitches(x, z)
               + blend[:, 2]*stitches(x, y))
    total = blend.sum(axis=1)
    return np.divide(pattern, total, out=np.ones_like(pattern), where=total > 1e-6)


def soften_profile(xyz, links, perspective):
    """Round protrusions along camera rays, keeping the fitted photo in place."""
    z = xyz[:, 2]
    depth = z.copy()
    for _ in range(32):
        depth = links @ depth
    # Diffuse the correction itself so adjacent triangles move together.
    # A smooth limit avoids flattening the ends of ears and paws.
    delta = .032 * np.tanh((depth - z) / .042)
    for _ in range(4):
        delta = links @ delta
    aligned = xyz.copy()
    aligned[:, 2] += delta
    aligned[:, :2] *= (1 - perspective * aligned[:, 2:]) / (1 - perspective * xyz[:, 2:])
    return aligned


def soften_back(mesh, confidence=None):
    """Clean only the hidden surface. Lock the camera-facing side and silhouette."""
    xyz = np.asarray(mesh.vertices)
    rgb = mesh.visual.vertex_colors[:, :3].astype(float)
    faces = mesh.faces
    links = smoother(faces, len(xyz))
    normals = np.array(mesh.vertex_normals)
    facing = normals[:, 2] - (xyz * normals).sum(axis=1) / 4.55
    # Smooth the transition on the surface, not across separate limbs.
    rear = np.clip((.15 - facing) / .55, 0, 1)
    for _ in range(10):
        rear = links @ rear
    rear *= np.clip((-.025 - facing) / .16, 0, 1)
    rear = rear[:, None]

    # Dampen the ripples left by the density grid. Limit displacement so
    # narrow fingers and projections keep their original volume.
    rounded = xyz.copy()
    for _ in range(55):
        delta = links @ rounded - rounded
        rounded += .78 * rear * delta
    offset = rounded - xyz
    length = np.linalg.norm(offset, axis=1, keepdims=True)
    rounded = xyz + offset * np.minimum(1, .022 / np.maximum(length, 1e-8))

    # Where the reverse photo could not be registered, remove faint bands
    # from extrapolation. Average yarn with similar hue, ignoring shadows.
    guide = rgb.copy()
    for _ in range(8):
        guide = links @ guide
    if confidence is None:
        confidence = np.zeros_like(rear)
    else:
        confidence = np.asarray(confidence).reshape(-1, 1)
    tint = guide - guide.mean(axis=1, keepdims=True)
    key = np.column_stack([xyz * 6, tint / 36, guide.mean(axis=1) / 110])
    anchors = np.random.default_rng(0).choice(len(key), size=len(key)//13, replace=False)
    if len(anchors) >= 48:
        tree = cKDTree(key[anchors])
        _, near = tree.query(key[anchors], k=48)
        local = np.median(guide[anchors[near]], axis=1)
        _, ids = tree.query(key, k=4)
        estimate = local[ids].mean(axis=1)
        guide += rear * (1-confidence) * (estimate-guide)
    # Use differences over a larger neighbourhood to distinguish true
    # garment edges from individual stitches.
    # Keep the geometry weights normalized even at sharp colour boundaries.
    graph = links.tocoo(copy=True)
    diff = guide[graph.row] - guide[graph.col]
    graph.data *= np.exp(-np.sum(diff*diff, axis=1) / (2 * 12**2))
    graph = graph.tocsr()
    graph = diags(1 / np.asarray(graph.sum(axis=1)).ravel()) @ graph
    smooth = guide
    for _ in range(40):
        smooth = graph @ smooth
    # Preserve the light and shade of each yarn colour, not the mottling
    # of an oblique image projected across a curved or hidden surface.
    softened_normals = normals.copy()
    for _ in range(8):
        softened_normals = links @ softened_normals
    fabric = stitch_rows(rounded, softened_normals)
    yarn = smooth + .78 * confidence * (rgb - smooth)
    # The rear photograph already contains stitches. Only synthesize full
    # loops where we had to extrapolate the yarn from the edge of the photo.
    relief = 1 + (fabric[:, None] - 1) * (1 - .84 * confidence)
    colors = rgb + rear * (yarn * relief - rgb)
    return trimesh.Trimesh(vertices=rounded, faces=faces,
        vertex_colors=np.rint(colors).clip(0,255).astype('uint8'), process=False)


def repaint(verts, faces, base, photo, weight, edge):
    """Wrap the yarn seen at the edge of the photo around the hidden side.

    TripoSR's own hidden-side colors are muddy. Rows of crochet run around a
    toy, so follow each row from the visible edge. The face is never sampled,
    because it is away from the edge.
    """
    rim = np.flatnonzero((weight > .3) & (edge < .065))
    if len(rim) < 200:
        return base
    average = smoother(faces, len(verts))
    own, sample = base, photo
    for _ in range(4):
        own = average @ own
    for _ in range(2):
        sample = average @ sample
    # Stay on the same row and draw from both sides, so light falling from the
    # left does not leave a seam down the back. The estimated color tells
    # neighboring parts apart, such as hair and a sleeve.
    lab = rgb2lab(own[None].clip(0, 255) / 255)[0]
    x, y, z = verts.T
    key = np.column_stack([x * .3, np.abs(x) * .7, y * 5, z * .4, lab * [.6, 1, 1] / 32])
    _, near = cKDTree(key[rim]).query(key, k=40)
    result = np.median(sample[rim][near], axis=1)
    for _ in range(6):
        result = average @ result
    return result


def project_back(verts, nz, base, image, alpha, view):
    """Colors and weights from a picture of the toy seen from behind."""
    turned = verts * [-1, 1, -1]
    seen = visibility(view(turned, .09), turned[:, 2])
    take = np.flatnonzero((nz < -.3) & (seen > .7))[::9]
    if not len(take):
        return None
    last = len(image) - 1
    score = np.inf
    for perspective in (0, .09, .17):
        flat = view(turned, perspective)[take] - .5
        for scale in (.88, .92, .96, 1., 1.04, 1.08, 1.12):
            for dx in np.linspace(-.12, .12, 13):
                for dy in np.linspace(-.04, .04, 5):
                    u, v = np.rint((flat*scale + [.5+dx, .5+dy]).clip(0, 1) * last).astype(int).T
                    cover = alpha[v, u].mean()
                    cost = .15*np.abs(image[v, u] - base[take]).mean() + 100*(1-cover)
                    if cost < score:
                        score, best, fit = cost, cover, (perspective, scale, dx, dy)
    if best < .75:
        return None  # A different pose was drawn; do not smear it on.
    xy = view(turned, *fit)
    u, v = np.rint(xy.clip(0, 1) * last).astype(int).T
    inner = minimum_filter(alpha, size=max(3, len(alpha) // 60))
    weight = np.clip((-nz-.04)/.4, 0, 1) * visibility(xy, turned[:, 2]) * np.clip((inner[v, u]-.3)*1.55, 0, 1)
    # The generated rear view may have moved an accessory or an entire
    # limb. Compare the hue of whole areas with the geometry model's color
    # estimate. Comparing single points would throw away stripes and spots,
    # which that estimate is too blurry to contain.
    rear = sample_yarn(image, xy)
    sigma = len(alpha) / 22
    cover = gaussian_filter(alpha, sigma)[..., None]
    area = gaussian_filter(image * alpha[..., None], (sigma, sigma, 0)) / np.maximum(cover, 1e-3)
    area = rgb2lab(sample_yarn(area, xy)[None].clip(0, 255) / 255)[0]
    guess = rgb2lab(base[None].clip(0, 255) / 255)[0]
    difference = np.linalg.norm((area - guess) * [.35, 1, 1], axis=1)
    weight *= np.clip((55 - difference)/20, 0, 1)
    return rear, weight


def project(mesh, image, alpha, back=None):
    xyz = np.asarray(mesh.vertices)
    base = mesh.visual.vertex_colors[:, :3].astype(float)
    normal = mesh.vertex_normals[:, 2]
    # Align the approximate TripoSR camera with the segmented input, using
    # its own predicted RGB to fit scale, perspective and image translation.
    def view(verts, perspective, scale=1, dx=0, dy=0):
        xy = verts[:, :2] / (1 - perspective * verts[:, 2:3])
        center = (xy.min(axis=0) + xy.max(axis=0)) / 2
        return (xy-center) * [.83, -.83] * scale / np.ptp(xy, axis=0).max() + [.5+dx, .5+dy]

    def coords(xy):
        return np.rint(xy.clip(0, 1) * (len(image)-1)).astype(int).T

    score = np.inf
    for perspective in (0, .09, .17, .24):
        xy = view(xyz, perspective)
        take = np.flatnonzero((normal > .38) & (visibility(xy, xyz[:, 2]) > .7))[::3]
        if not len(take):
            continue
        for scale in (.94, .97, 1., 1.03):
            for dx in (-.014, 0, .014):
                for dy in (-.014, 0, .014):
                    u, v = coords((xy[take]-.5)*scale + [.5+dx,.5+dy])
                    cost = np.abs(image[v, u] - base[take]).mean() + 60*(1-alpha[v, u]).mean()
                    if cost < score:
                        score = cost
                        fit = perspective, scale, dx, dy
    if not np.isfinite(score):
        return mesh

    # Densify the surface, preserving the AI geometry and the hidden-side
    # colors. The exported GLB carries the detail even outside this viewer.
    links = smoother(mesh.faces, len(xyz))
    rounded = soften_profile(xyz, links, fit[0])
    # Average the orientation over neighbouring stitches so noisy normals
    # cannot switch repeatedly between the two photos along the same seam.
    guide = normal
    for _ in range(3):
        guide = links @ guide
    normal = normal + (guide - normal) * np.clip(1 - np.abs(guide) / .45, 0, 1)
    verts, faces, attr = trimesh.remesh.subdivide(
        xyz, mesh.faces, vertex_attributes={'rgb': base, 'nz': normal[:, None], 'shape': rounded})
    shape = attr['shape']
    xy = view(verts, *fit)
    u, v = coords(xy)
    nz = attr['nz'].ravel()
    front = np.clip((nz-.04)/.48, 0, 1)
    # Skip the outermost pixels, which mix in the photo's background.
    inner = minimum_filter(alpha, size=max(3, len(alpha) // 70))
    weight = front * visibility(xy, verts[:, 2]) * np.clip((inner[v, u]-.3)*1.55, 0, 1)
    photo = sample_yarn(image, xy)
    edge = distance_transform_edt(alpha > .5)[v, u] / len(alpha)
    behind = project_back(verts, nz, attr['rgb'], *back, view) if back else None
    hidden = repaint(verts, faces, attr['rgb'], photo, weight, edge)
    confidence = None
    if behind:
        confidence = behind[1][:, None]
        hidden += behind[1][:, None] * (behind[0] - hidden)
    rgb = hidden + weight[:, None] * (photo - hidden)
    # Sample the original embroidery between the old vertices so small pupils
    # and mouth stitches survive interpolation. Limit GLB size on large meshes.
    if len(verts) < 135000:
        features = {'rgb': rgb, 'weight': weight[:, None], 'shape': shape}
        if confidence is not None:
            features['confidence'] = confidence
        verts, faces, detail = trimesh.remesh.subdivide(
            verts, faces, vertex_attributes=features)
        confidence = detail.get('confidence')
        shape = detail['shape']
        detail_photo = sample_yarn(image, view(verts, *fit))
        blend = np.clip((detail['weight'] - .32) / .4, 0, 1)
        rgb = detail['rgb'] + blend * (detail_photo - detail['rgb'])
    return soften_back(trimesh.Trimesh(vertices=shape, faces=faces,
        vertex_colors=np.rint(rgb).clip(0,255).astype('uint8'), process=False), confidence)
