"""Independent check of the KL-direction figure, using SciPy instead of the article's JavaScript.

Target p = 1/2 N(-d, s^2) + 1/2 N(d, s^2); model q = N(mu, sigma^2).
Run: uv run --with numpy --with scipy python scripts/verify-kl-direction.py
"""
import numpy as np
from scipy import integrate, optimize, stats

S = 0.5


def log_p(x, d):
    return np.logaddexp(stats.norm.logpdf(x, -d, S), stats.norm.logpdf(x, d, S)) + np.log(0.5)


def forward_kl(mu, sigma, d):
    f = lambda x: np.exp(log_p(x, d)) * (log_p(x, d) - stats.norm.logpdf(x, mu, sigma))
    return integrate.quad(f, -d - 12 * S, d + 12 * S, points=[-d, d], limit=200)[0]


def reverse_kl(mu, sigma, d):
    f = lambda x: stats.norm.pdf(x, mu, sigma) * (stats.norm.logpdf(x, mu, sigma) - log_p(x, d))
    return integrate.quad(f, mu - 12 * sigma, mu + 12 * sigma, limit=200)[0]


def fit(kl, start, d):
    result = optimize.minimize(lambda v: kl(v[0], np.exp(v[1]), d), start, method="Nelder-Mead", options={"xatol": 1e-9, "fatol": 1e-12, "maxiter": 4000})
    return result.x[0], np.exp(result.x[1]), result.fun


def curvature_at_centre(d):
    """d^2/dmu^2 of reverse KL at mu = 0, with sigma at its best value along mu = 0."""
    sigma = np.exp(optimize.minimize_scalar(lambda l: reverse_kl(0, np.exp(l), d), bounds=(np.log(0.05), np.log(10)), method="bounded").x)
    h = 1e-3
    return (reverse_kl(h, sigma, d) - 2 * reverse_kl(0, sigma, d) + reverse_kl(-h, sigma, d)) / h**2


for d in (1.5, 2.5):
    mu, sigma, value = fit(forward_kl, [1.0, 0.0], d)
    print(f"d={d} forward: mu={mu:.4f} sigma={sigma:.4f} (closed form {np.sqrt(S**2 + d**2):.4f}) KL={value:.4f}")
    mu, sigma, value = fit(reverse_kl, [1.0, np.log(0.6)], d)
    print(f"d={d} reverse: mu={mu:.4f} sigma={sigma:.4f} KL={value:.4f} (ln 2 = {np.log(2):.4f})")

for d in (0.5, 1.5, 3.0):
    print(f"d={d} centre curvature {curvature_at_centre(d):+.4f} (positive: the centred fit stays a local minimum)")


def peak_fit(d):
    """Reverse-KL descent started on the right-hand peak."""
    return fit(reverse_kl, [d, np.log(S)], d)


def centre_fit(d):
    return fit(reverse_kl, [0.0, np.log(np.sqrt(S**2 + d**2))], d)


# d_c: smallest separation where a one-peak (off-centre) minimum exists.
low, high = 0.5, 2.5
while high - low > 1e-4:
    mid = (low + high) / 2
    low, high = (low, mid) if peak_fit(mid)[0] > 1e-3 else (mid, high)
print(f"one-peak reverse-KL minima appear at d_c = {high:.3f} (d/s = {high / S:.2f})")

# d_g: separation where the one-peak fit becomes cheaper than the centred one.
switch = optimize.brentq(lambda d: peak_fit(d)[2] - centre_fit(d)[2], high + 1e-3, 3.0, xtol=1e-5)
print(f"global reverse-KL minimum switches to one peak at d_g = {switch:.3f} (d/s = {switch / S:.2f})")
