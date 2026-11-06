import { LOCAL_STORAGE_KEYS, ROUTES } from '../../../constants/globalConstants';
import { parseVodPlaylists } from '../../../Models';
import { ConfigService, DetailService, UserService } from '../../../Services';
import { constructRails } from '../../utils';
import { getLocalProgress } from '../../../utils';

export default async function (page, { movieId, cmpShown }) {
  page.removePoster?.()
  const movie = await DetailService.getMovie(movieId);

  let movieTrailerId = '';
  let movieTrailerUrl = '';
  let favorited = movie.favorited;
  let last_position = 0;

  if (movie.trailer) {
    const movieTrailer = await fetch(
      `${ConfigService.applicasterUrl}/getMovie?id=${movie.trailer.trim()}`
    );
    const res = await movieTrailer.json();

    movieTrailerId = res.entry[0].id;

    movieTrailerUrl = res.entry[0].content.src;
  } else {
    movieTrailerUrl = movie.trailerUrl;
  }

  if (localStorage.getItem(LOCAL_STORAGE_KEYS.USER_DATA)) {
    // const resFav = await UserService.getFavorites();
    const localPosition = getLocalProgress(movieId);

    if (localPosition !== undefined) {
      // Prefer the locally saved recently-watched progress; skip the API call.
      last_position = localPosition;
    } else {
      const resProgress = await UserService.getProgress(movieId);
      last_position = resProgress?.data?.progress?.position;
    }
    // favorited = resFav?.data?.favorites?.some((element) => element.id === movieId);
  }

  let movieVODS;
  if (movie?.playlists) {
    const parsedMovies = movie.playlists.map((playlist) => parseVodPlaylists(playlist));
    movieVODS = constructRails(parsedMovies, !!ROUTES.VOD);
  }

  page.props = {
    movie,
    movieId,
    movieTrailerId,
    movieTrailerUrl,
    cmpShown,
    favorited,
    last_position,
    playlistVODS: movieVODS,
  };
}
